import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Workbook } from 'exceljs';
import type { Server } from 'node:http';
import * as request from 'supertest';
import {
  AnimalWeightsController,
  HistoricalAnimalWeightsController,
  WeightPreferencesController,
} from '../../../src/app/animal/animal-weights.controller';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../../src/context/animal/application/animal-access-policy';
import { Animal } from '../../../src/context/animal/domain/animal';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { AnimalWriteCoordinator } from '../../../src/context/animal-transfer/application/animal-write-coordinator';
import { MongoAnimalWeights } from '../../../src/context/animal-weight/infrastructure/mongo-animal-weights';
import { MedicalDocumentReviewer } from '../../../src/context/medical-document/application/medical-document-reviewer';
import { MedicalDocumentAnimalAccess } from '../../../src/context/medical-document/application/medical-document-animal-access';
import type { MedicalDocumentCodeGenerator } from '../../../src/context/medical-document/application/medical-document-code-generator';
import type { MedicalDocumentStorage } from '../../../src/context/medical-document/domain/medical-document-storage';
import {
  MedicalDocument,
  MedicalDocumentStatus,
  MedicalDocumentType,
  type MedicalDocumentExtraction,
} from '../../../src/context/medical-document/domain/medical-document';
import { MongoMedicalDocumentRepository } from '../../../src/context/medical-document/infrastructure/persistence/mongo/mongo-medical-document-repository';
import { Uuid } from '../../../src/context/shared/domain/value-object/Uuid';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { archiveAnimal } from '../fixtures/ownership-archive.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';
import { TransferAcceptanceMongoFixture } from './support/transfer-acceptance-mongo-fixture';
import { readAcceptanceMongoSettings } from './support/transfer-acceptance-mongo-safety';

type WeightTestRequest = {
  headers: { authorization?: string };
  user?: { id: string };
};

describe('Animal weight history with Mongo and the HTTP controller', () => {
  it('projects the latest chronological weight, protects writes and retains the history after ownership changes', async () => {
    const fixture = new TransferAcceptanceMongoFixture();
    await fixture.open(readAcceptanceMongoSettings(process.env));
    try {
      const { connection, rows, ownership, writer } = fixture.left;
      const weights = new MongoAnimalWeights(connection);
      const repository = new MongoAnimalRepository(
        rows.animals as never,
        weights,
      );
      const module = await Test.createTestingModule({
        controllers: [
          AnimalWeightsController,
          HistoricalAnimalWeightsController,
          WeightPreferencesController,
        ],
        providers: [
          { provide: MongoAnimalWeights, useValue: weights },
          {
            provide: AnimalAccessPolicy,
            useValue: new AnimalAccessPolicy(repository, ownership),
          },
          { provide: AnimalWriteCoordinator, useValue: writer },
        ],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate: (context: ExecutionContext) => {
            const req = context.switchToHttp().getRequest<WeightTestRequest>();
            const actor = req.headers.authorization?.split(' ')[1];
            if (!actor) return false;
            req.user = { id: actor };
            return true;
          },
        })
        .compile();
      const app = module.createNestApplication<INestApplication<Server>>();
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          transform: true,
          forbidNonWhitelisted: true,
        }),
      );
      app.useGlobalFilters(new HttpExceptionFilter());
      try {
        await app.init();
        await rows.users.collection.insertMany([
          { id: otpActor, name: 'Ana', identificationNumber: 'weight-user-a' },
          { id: otpOther, name: 'Luis', identificationNumber: 'weight-user-b' },
        ]);
        const animalId = id(701);
        const createdAt = '2025-02-01T02:00:00.000Z';
        await repository.insert(
          Animal.fromPrimitives({
            ...archiveAnimal,
            id: animalId,
            ownerId: otpActor,
            createdAt,
            weight: 12,
          }),
        );
        const route = `/animals/${animalId}/weights`;
        const api = () => request(app.getHttpServer());
        const auth = (actor = otpActor) => `Bearer ${actor}`;
        const preferencesRoute = '/users/me/weight-preferences';
        await api()
          .get(preferencesRoute)
          .set('Authorization', auth())
          .expect(200, { unit: 'KG', favorableTrend: 'GAIN' });
        await api()
          .put(preferencesRoute)
          .set('Authorization', auth())
          .send({ unit: 'LB', favorableTrend: 'LOSS' })
          .expect(200);
        await api()
          .get(preferencesRoute)
          .set('Authorization', auth())
          .expect(200, { unit: 'LB', favorableTrend: 'LOSS' });
        await api()
          .get(preferencesRoute)
          .set('Authorization', auth(otpOther))
          .expect(200, { unit: 'KG', favorableTrend: 'GAIN' });
        const get = (actor = otpActor) =>
          api().get(route).set('Authorization', `Bearer ${actor}`);
        const post = (key: number, actor = otpActor) =>
          api()
            .post(route)
            .set('Authorization', `Bearer ${actor}`)
            .set('Idempotency-Key', id(key));
        const initial = (await get().expect(200)).body as {
          items: Array<{ id: string }>;
        };
        expect(initial).toMatchObject({
          currentWeightKg: 12,
          items: [{ date: '2025-01-31', source: 'INITIAL', deltaKg: null }],
        });
        const measurement = { date: '2025-02-03', weight: 33, unit: 'LB' };
        await post(702, otpOther).send(measurement).expect(403);
        await post(702)
          .send({ ...measurement, date: '2099-01-01' })
          .expect(400);
        const overlapping = await Promise.all([
          post(702).send(measurement),
          post(702).send(measurement),
        ]);
        expect(overlapping.map(({ status }) => status).sort()).toEqual([
          200, 201,
        ]);
        const created = overlapping.find(({ status }) => status === 201)!;
        const { id: recentId } = created.body as { id: string };
        await post(702)
          .send(measurement)
          .expect(200, created.body as object);
        await post(702)
          .send({ ...measurement, weight: 32 })
          .expect(409);
        await post(703)
          .send({ date: '2025-01-01', weight: 9, unit: 'KG' })
          .expect(201);
        await get()
          .query({ from: '2025-02-01', to: '2025-03-01', limit: 1 })
          .expect(200)
          .expect(({ body }) =>
            expect(body).toMatchObject({
              items: [{ id: recentId, deltaKg: 2.96854821 }],
            }),
          );
        const firstPage = (await get().query({ limit: 1 }).expect(200))
          .body as { nextCursor: string };
        await get()
          .query({ cursor: firstPage.nextCursor, limit: 1 })
          .expect(200)
          .expect(({ body }) =>
            expect(body).toMatchObject({
              items: [{ id: initial.items[0].id, deltaKg: 3 }],
            }),
          );

        const update = api()
          .put(`${route}/${recentId}`)
          .set('Authorization', `Bearer ${otpActor}`);
        await update
          .send({ date: '2024-12-05', unit: 'KG', weight: 20, version: 1 })
          .expect(200);
        await api()
          .delete(`${route}/${initial.items[0].id}`)
          .query({ version: 1 })
          .set('Authorization', `Bearer ${otpActor}`)
          .expect(204);
        const current = await repository.findById(new Uuid(animalId));
        expect(current?.weight?.value).toBe(9);
        if (!current) throw new Error('Expected the active animal');
        await repository.update(
          Animal.fromPrimitives({ ...current.toPrimitives(), weight: 10 }),
          current,
        );

        await api()
          .get(`${route}/export`)
          .set('Authorization', auth(otpOther))
          .expect(403);
        const exportResponse = await api()
          .get(`${route}/export`)
          .set('Authorization', auth())
          .buffer(true)
          .parse((response, done) => {
            const chunks: Buffer[] = [];
            response.on('data', (chunk: Buffer) => chunks.push(chunk));
            response.on('end', () => done(null, Buffer.concat(chunks)));
            response.on('error', (error: Error) => done(error, null));
          })
          .expect(200)
          .expect('Content-Type', /spreadsheetml\.sheet/);
        const workbook = await new Workbook().xlsx.load(
          new Uint8Array(exportResponse.body as Buffer).buffer,
        );
        const sheet = workbook.getWorksheet(1)!;
        expect(sheet.getRow(1).values).toEqual([
          undefined,
          'Fecha',
          'Peso (kg)',
          'Peso (lb)',
          'Variación (kg)',
          'Origen',
        ]);
        expect(sheet.rowCount).toBe(4);
        expect(sheet.getCell('B2').value).toBe(20);
        expect(sheet.getCell('D3').value).toBe(-11);

        const period = await rows.periods
          .findOne({ animalId, ownerId: otpActor, status: 'ACTIVE' })
          .lean()
          .exec();
        if (!period) throw new Error('Expected an active ownership period');
        const archiveId = id(710);
        const capturedAt = new Date().toISOString();
        const historicalRoute = `/animal-ownership-history/${period.id}/weights`;
        await api()
          .get(historicalRoute)
          .set('Authorization', auth())
          .expect(404);
        await connection.transaction(async (session) => {
          await weights.captureForPeriod(
            {
              id: archiveId,
              animalId,
              ownerId: otpActor,
              recipientId: otpOther,
              periodId: period.id,
              transferId: id(711),
              ownershipVersion: period.ownershipVersion,
            },
            capturedAt,
            session,
            connection,
          );
          await rows.periods
            .updateOne(
              { id: period.id },
              { $set: { status: 'CLOSED', archiveId, endedAt: capturedAt } },
              { session },
            )
            .exec();
          await rows.animals
            .updateOne(
              { id: animalId },
              { $set: { ownerId: otpOther } },
              { session },
            )
            .exec();
        });
        await get().expect(403);
        await get(otpOther)
          .expect(200)
          .expect(({ body }) =>
            expect(body).toMatchObject({
              currentWeightKg: 10,
              items: [
                { weightKg: 10, source: 'MANUAL', deltaKg: 1 },
                { weightKg: 9, deltaKg: -11 },
                { id: recentId, weightKg: 20, deltaKg: null },
              ],
            }),
          );
        await weights.update(animalId, otpOther, recentId, 2, {
          date: '2024-12-05',
          weightKg: 22,
        });
        await api()
          .get(historicalRoute)
          .set('Authorization', auth(otpOther))
          .expect(404);
        const previous = await api()
          .get(historicalRoute)
          .set('Authorization', auth())
          .query({ limit: 2 })
          .expect(200);
        expect(previous.body).toMatchObject({
          readOnly: true,
          capturedAt,
          currentWeightKg: 10,
        });
        await api()
          .get(historicalRoute)
          .set('Authorization', auth())
          .query({
            cursor: (previous.body as { nextCursor: string }).nextCursor,
            limit: 2,
          })
          .expect(200)
          .expect(({ body }) =>
            expect(body).toMatchObject({
              items: [{ id: recentId, weightKg: 20, deltaKg: null }],
            }),
          );
      } finally {
        await app.close();
      }
    } finally {
      await fixture.close();
    }
  });

  it('records a confirmed clinical weight atomically, without duplicating or restoring a deleted measurement', async () => {
    const fixture = new TransferAcceptanceMongoFixture();
    await fixture.open(readAcceptanceMongoSettings(process.env));
    try {
      const {
        animalIds: [animalId],
      } = await fixture.seedAcceptance(1);
      const { connection, rows, ownership } = fixture.left;
      const weights = new MongoAnimalWeights(connection);
      await weights.onModuleInit();
      const repository = new MongoMedicalDocumentRepository(
        rows.medical as never,
        weights,
      );
      const animals = new MongoAnimalRepository(rows.animals as never, weights);
      let codeSequence = 0;
      const reviewer = new MedicalDocumentReviewer(
        repository,
        {
          copyObject: jest.fn().mockResolvedValue(undefined),
          deleteObject: jest.fn().mockResolvedValue(undefined),
        } as unknown as MedicalDocumentStorage,
        animals,
        new MedicalDocumentAnimalAccess(animals, ownership),
        {
          generate: () =>
            Promise.resolve({
              value: `H-57-${String(++codeSequence).padStart(2, '0')}`,
              sequence: codeSequence,
              countryCode: '57',
            }),
        } as unknown as MedicalDocumentCodeGenerator,
      );
      const clinicalType = MedicalDocumentType.ClinicalHistory;
      const extraction: MedicalDocumentExtraction = {
        documentType: clinicalType,
        documentDate: '2025-04-16',
        patient: { weight: '27,5 libras' },
        patientHints: [],
        diagnoses: [],
        medications: [],
        vaccinations: [],
        medicalOrders: [],
        additionalFields: {},
        warnings: [],
      };
      const createIntake = async (data: MedicalDocumentExtraction) => {
        const doc = MedicalDocument.create(
          otpActor,
          [animalId],
          'history.pdf',
          'application/pdf',
          100,
          'intake/source.pdf',
        );
        doc.markAnalyzing();
        doc.completeAnalysis(
          clinicalType,
          [{ category: clinicalType }],
          { [clinicalType]: data },
          { provider: 'TEST' },
        );
        await repository.save(doc);
        return doc;
      };
      const accept = (doc: MedicalDocument, data: MedicalDocumentExtraction) =>
        reviewer.accept(doc.id, otpActor, doc.version, clinicalType, data, [
          { animalId, extractedItemIds: [] },
        ]);
      const list = () => weights.list(animalId, { limit: 10 });
      const noDate = { ...extraction, documentDate: undefined };
      await accept(await createIntake(noDate), noDate);
      const document = await createIntake(extraction);
      expect(await list()).toMatchObject({ items: [] });
      jest
        .spyOn(weights, 'clinical')
        .mockRejectedValueOnce(new Error('Synthetic weight write failure'));
      await expect(accept(document, extraction)).rejects.toThrow(
        'Synthetic weight write failure',
      );
      expect(await repository.findById(document.id)).toMatchObject({
        status: MedicalDocumentStatus.ReviewPending,
      });
      expect(await list()).toMatchObject({ items: [] });
      await accept(document, extraction);
      expect(await repository.findById(document.id)).toMatchObject({
        status: MedicalDocumentStatus.Accepted,
      });
      const first = await list();
      expect(first.items).toHaveLength(1);
      const [measurement] = first.items;
      expect(measurement).toMatchObject({
        date: '2025-04-16',
        source: 'CLINICAL_HISTORY',
      });
      expect(measurement.weightKg).toBeCloseTo(12.473790175, 8);
      expect(
        (await animals.findById(new Uuid(animalId)))?.weight?.value,
      ).toBeCloseTo(12.473790175, 8);
      await accept(document, extraction);
      expect(await list()).toEqual(first);
      await weights.remove(
        animalId,
        otpActor,
        measurement.id,
        measurement.version,
        new Date(),
      );
      await accept(document, extraction);
      expect(await list()).toMatchObject({ items: [], currentWeightKg: null });
    } finally {
      await fixture.close();
    }
  });
});
