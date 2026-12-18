import {
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import {
  DewormingController,
  HistoricalDewormingController,
} from '../../../src/app/animal-deworming/deworming.controller';
import { AnimalWeightsController } from '../../../src/app/animal/animal-weights.controller';
import { CatalogsController } from '../../../src/app/catalogs/catalogs.controller';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../../src/context/animal/application/animal-access-policy';
import { Animal } from '../../../src/context/animal/domain/animal';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { AnimalWriteCoordinator } from '../../../src/context/animal-transfer/application/animal-write-coordinator';
import { MongoDeworming } from '../../../src/context/animal-deworming/mongo-deworming';
import { dewormingFields } from '../../../src/context/animal-deworming/deworming-record';
import { MongoAnimalWeights } from '../../../src/context/animal-weight/infrastructure/mongo-animal-weights';
import type { AwsManualPhotoStorage } from '../../../src/context/animal-genealogy/infrastructure/aws-manual-photo-storage';
import { CatalogsFinder } from '../../../src/context/catalogs/application/catalogs-finder';
import { CatalogsSeeder } from '../../../src/context/catalogs/application/catalogs-seeder';
import type { DewormingProductType } from '../../../src/context/catalogs/domain/deworming-product-type';
import {
  DewormingProductTypeEntity,
  DewormingProductTypeSchema,
} from '../../../src/context/catalogs/infrastructure/persistence/mongo/catalogs.schema';
import { MongoCatalogsRepository } from '../../../src/context/catalogs/infrastructure/persistence/mongo/mongo-catalogs-repository';
import type { NotificationRecord } from '../../../src/context/notification/domain/notification';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { archiveAnimal } from '../fixtures/ownership-archive.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';
import { TransferAcceptanceMongoFixture } from './support/transfer-acceptance-mongo-fixture';
import { readAcceptanceMongoSettings } from './support/transfer-acceptance-mongo-safety';

describe('Deworming and ownership change', () => {
  it('keeps the application, copies the label and routes future reminders to the new owner', async () => {
    const fixture = new TransferAcceptanceMongoFixture();
    let app: INestApplication<Server> | undefined;
    try {
      await fixture.open(readAcceptanceMongoSettings(process.env));
      const { connection, rows, ownership, writer } = fixture.left;
      const upload = jest.fn().mockResolvedValue('original-version');
      const copy = jest
        .fn()
        .mockResolvedValue(['archived-version', 'recipient-version']);
      const sign = jest.fn().mockResolvedValue({
        downloadUrl: 'https://example.test/label',
        expiresIn: 300,
      });
      const weights = new MongoAnimalWeights(connection);
      const storage = new MongoDeworming(
        connection,
        {
          write: upload,
          copyForTransfer: copy,
          download: sign,
        } as unknown as AwsManualPhotoStorage,
        weights,
      );
      const repository = new MongoAnimalRepository(
        rows.animals as never,
        weights,
      );
      const productTypeModel = connection.model(
        DewormingProductTypeEntity.name,
        DewormingProductTypeSchema,
      );
      await productTypeModel.init();
      const catalogModels = [
        ...Array<undefined>(11).fill(undefined),
        productTypeModel,
      ] as unknown as ConstructorParameters<typeof MongoCatalogsRepository>;
      const catalogs = new MongoCatalogsRepository(...catalogModels);
      const seeder = new CatalogsSeeder(catalogs);
      await seeder.seedDewormingProductTypes();
      await seeder.seedDewormingProductTypes();
      const module = await Test.createTestingModule({
        controllers: [
          DewormingController,
          HistoricalDewormingController,
          AnimalWeightsController,
          CatalogsController,
        ],
        providers: [
          { provide: MongoDeworming, useValue: storage },
          { provide: MongoAnimalWeights, useValue: weights },
          { provide: CatalogsFinder, useValue: new CatalogsFinder(catalogs) },
          {
            provide: AnimalAccessPolicy,
            useValue: new AnimalAccessPolicy(repository, ownership),
          },
          { provide: AnimalWriteCoordinator, useValue: writer },
        ],
      })
        .overrideGuard(JwtAuthGuard)
        .useValue({
          canActivate(context: ExecutionContext) {
            const req = context.switchToHttp().getRequest<{
              headers: { authorization?: string };
              user?: { id: string };
            }>();
            const actor = req.headers.authorization;
            if (!actor) return false;
            req.user = { id: actor };
            return true;
          },
        })
        .compile();
      app = module.createNestApplication<INestApplication<Server>>();
      app.useGlobalPipes(
        new ValidationPipe({
          whitelist: true,
          forbidNonWhitelisted: true,
          transform: true,
        }),
      );
      app.useGlobalFilters(new HttpExceptionFilter());
      await app.init();
      const animalId = id(760);
      await repository.insert(
        Animal.fromPrimitives({
          ...archiveAnimal,
          id: animalId,
          ownerId: otpActor,
          createdAt: '2025-01-02T12:00:00.000Z',
          weight: 12,
        }),
      );
      const api = request(app.getHttpServer());
      const productTypes = '/catalogs/deworming-product-types';
      const internal = (
        await api.get(productTypes).query({ type: 'INTERNAL' }).expect(200)
      ).body as DewormingProductType[];
      const external = (
        await api.get(productTypes).query({ type: 'EXTERNAL' }).expect(200)
      ).body as DewormingProductType[];
      const mixed = (
        await api.get(productTypes).query({ type: 'MIXED' }).expect(200)
      ).body as DewormingProductType[];
      expect(internal.map(({ name }) => name)).toEqual([
        'Tableta o comprimido',
        'Tableta masticable',
        'Suspensión oral',
        'Pasta oral',
        'Inyectable',
      ]);
      expect(external.map(({ name }) => name)).toEqual([
        'Pipeta',
        'Tableta masticable',
        'Collar antiparasitario',
        'Spray',
        'Champú antiparasitario',
      ]);
      expect(internal[1].id).not.toBe(external[1].id);
      expect(mixed.map(({ name }) => name)).toEqual([
        'Tableta',
        'Tableta masticable',
        'Pipeta',
        'Solución tópica',
        'Solución inyectable',
      ]);
      expect(mixed.map(({ sortOrder }) => sortOrder)).toEqual([1, 2, 3, 4, 5]);
      expect(mixed.every(({ type }) => type === 'MIXED')).toBe(true);
      const allTypes = [...internal, ...external, ...mixed];
      expect(new Set(allTypes.map(({ id }) => id)).size).toBe(15);
      await api.get(productTypes).expect(200, allTypes);
      await api.get(productTypes).query({ type: 'INVALID' }).expect(400);
      const route = `/animals/${animalId}/deworming`;
      const getWeights = (owner = otpActor) =>
        api.get(`/animals/${animalId}/weights`).set('Authorization', owner);
      const data = {
        appliedOn: '2025-02-03',
        type: 'INTERNAL',
        brand: 'Producto de prueba',
        dose: 'Texto libre de prueba',
        weight: 20,
        weightUnit: 'LB',
        nextDoseDate: '2099-02-12',
        reminderDays: [7, 1, 0],
      };
      const png = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jTwAAAABJRU5ErkJggg==',
        'base64',
      );
      const post = (key: number) =>
        api
          .post(route)
          .set('Authorization', otpActor)
          .set('Idempotency-Key', id(key));
      await post(761)
        .send({ ...data, nextDoseDate: data.appliedOn })
        .expect(400);
      await post(761)
        .send({ ...data, veterinarian: 'Unexpected' })
        .expect(400);
      await post(761)
        .send({ ...data, productTypeId: external[0].id })
        .expect(400);
      await post(761)
        .send({ ...data, weightUnit: null })
        .expect(400);
      const saveWeight = weights.deworming.bind(weights);
      jest
        .spyOn(weights, 'deworming')
        .mockImplementationOnce(async (...args) => {
          await saveWeight(...args);
          throw new Error('Test rollback after weight insert');
        });
      await post(764).send(data).expect(500);
      await api.get(route).set('Authorization', otpActor).expect(200, {
        items: [],
        nextCursor: null,
      });
      await getWeights()
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            currentWeightKg: 12,
            items: [{ source: 'INITIAL', weightKg: 12 }],
          });
        });
      const create = () =>
        post(761)
          .field(
            'data',
            JSON.stringify({ ...data, productTypeId: internal[0].id }),
          )
          .attach('label', png, {
            filename: 'etiqueta.png',
            contentType: 'image/png',
          });
      const created = (await create().expect(201)).body as {
        id: string;
        version: number;
      };
      await create().expect(200);
      const importedKg = 20 * 0.45359237;
      await getWeights()
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            currentWeightKg: importedKg,
            items: [
              {
                source: 'DEWORMING',
                date: data.appliedOn,
                weightKg: importedKg,
              },
              { source: 'INITIAL', weightKg: 12 },
            ],
          });
        });
      expect(upload).toHaveBeenCalledTimes(1);
      const sourcePrefix = `users/${otpActor}/animals/${animalId}/desparasitacion/${created.id}/`;
      expect(upload).toHaveBeenCalledWith(
        expect.stringContaining(sourcePrefix),
        png,
        expect.any(Object),
      );
      const detailPath = `${route}/${created.id}`;
      await api.get(detailPath).set('Authorization', otpOther).expect(403);
      await api
        .get(`${detailPath}/label/download-url`)
        .set('Authorization', otpActor)
        .expect(200);
      const older = {
        ...data,
        appliedOn: '2024-02-03',
        brand: 'Anterior',
        weight: 18,
        weightUnit: 'KG',
        reminderDays: [],
      };
      const olderRecord = (await post(762).send(older).expect(201)).body as {
        id: string;
      };
      const editOlder = () =>
        api.put(`${route}/${olderRecord.id}`).set('Authorization', otpActor);
      await editOlder()
        .send({
          ...older,
          version: 1,
          dose: 'Dosis editada',
          notes: 'Observación',
          weight: 21,
        })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            version: 2,
            dose: 'Dosis editada',
            notes: 'Observación',
            weightKg: 21,
          }),
        );
      await editOlder()
        .send({ ...older, version: 1 })
        .expect(409);
      await api
        .get(`${route}/current`)
        .set('Authorization', otpActor)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            currentWeightKg: importedKg,
            external: null,
            mixed: null,
            internal: {
              id: created.id,
              weightLb: 20,
              dose: data.dose,
              hasLabel: true,
              productTypeId: internal[0].id,
              productTypeName: 'Tableta o comprimido',
            },
          });
        });
      const firstPage = (
        await api
          .get(route)
          .set('Authorization', otpActor)
          .query({ limit: 1 })
          .expect(200)
      ).body as { nextCursor: string };
      await api
        .get(route)
        .set('Authorization', otpActor)
        .query({ limit: 1, cursor: firstPage.nextCursor })
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            items: [
              { brand: 'Anterior', productTypeId: null, productTypeName: null },
            ],
            nextCursor: null,
          });
        });

      await editOlder()
        .send({ ...older, version: 2, productTypeId: internal[1].id })
        .expect(200);
      await editOlder()
        .send({ ...older, version: 3 })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({ productTypeId: internal[1].id }),
        );
      await editOlder()
        .send({ ...older, version: 4, type: 'EXTERNAL' })
        .expect(400);
      await editOlder()
        .send({
          ...older,
          version: 4,
          type: 'EXTERNAL',
          productTypeId: external[1].id,
        })
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            productTypeId: external[1].id,
            productTypeName: 'Tableta masticable',
          }),
        );

      await post(763)
        .send({ ...older, appliedOn: '2099-02-01', weight: null })
        .expect(400);
      await post(763)
        .send({ ...older, weight: null, weightUnit: null })
        .expect(201)
        .expect(({ body }) => {
          expect(body).toMatchObject({ weightKg: null, weightLb: null });
        });
      const oldRecord = { _id: olderRecord.id };
      const oldCreatedAt = '2025-01-01T08:00:00.000Z';
      await connection
        .db!.collection<{
          _id: string;
          createdAt: string;
        }>('animal_deworming_records')
        .updateOne(oldRecord, {
          $set: { createdAt: oldCreatedAt },
        });
      const beforeDeadline = '2025-01-03T07:59:59.999Z';
      const atDeadline = '2025-01-03T08:00:00.000Z';
      const editFields = dewormingFields(
        { ...older, type: 'EXTERNAL', weightUnit: 'KG' },
        new Date(beforeDeadline),
      );
      await expect(
        storage.update(
          animalId,
          otpActor,
          olderRecord.id,
          5,
          editFields,
          beforeDeadline,
          false,
        ),
      ).resolves.toMatchObject({
        createdAt: oldCreatedAt,
        version: 6,
      });
      await expect(
        storage.update(
          animalId,
          otpActor,
          olderRecord.id,
          6,
          editFields,
          atDeadline,
          false,
        ),
      ).rejects.toThrow('DEWORMING_EDIT_WINDOW_EXPIRED');
      await editOlder()
        .send({ ...older, type: 'EXTERNAL', version: 6 })
        .expect(409)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            message: 'DEWORMING_EDIT_WINDOW_EXPIRED',
          });
        });
      const remove = (owner: string, version: number) =>
        api
          .delete(`${route}/${olderRecord.id}`)
          .set('Authorization', owner)
          .query({ version });
      await remove(otpOther, 6).expect(403);
      await remove(otpActor, 5).expect(409);
      await Promise.all([
        remove(otpActor, 6).expect(204),
        remove(otpActor, 6).expect(204),
      ]);
      await remove(otpActor, 6).expect(204);
      await api
        .get(`${route}/${olderRecord.id}`)
        .set('Authorization', otpActor)
        .expect(404);
      await api
        .get(`${route}/current`)
        .set('Authorization', otpActor)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({ external: null });
        });
      const mixture = {
        ...data,
        appliedOn: '2025-03-01',
        type: 'MIXED',
        dose: '0,75 ml',
        weight: null,
        weightUnit: null,
        productTypeId: mixed[3].id,
      };
      await productTypeModel.updateOne(
        { _id: mixed[4].id },
        { isActive: false },
      );
      await seeder.seedDewormingProductTypes();
      await api
        .get(productTypes)
        .query({ type: 'MIXED' })
        .expect(200, mixed.slice(0, 4));
      for (const productTypeId of [external[0].id, mixed[4].id, id(770)])
        await post(767)
          .send({ ...mixture, productTypeId })
          .expect(400);
      const firstMixed = (await post(767).send(mixture).expect(201)).body as {
        id: string;
      };
      const lastMixed = (
        await post(768)
          .send({ ...mixture, appliedOn: '2025-04-01' })
          .expect(201)
      ).body as { id: string };
      const current = (owner = otpActor) =>
        api.get(`${route}/current`).set('Authorization', owner).expect(200);
      expect((await current()).body).toMatchObject({
        internal: { id: created.id },
        external: null,
        mixed: {
          id: lastMixed.id,
          type: 'MIXED',
          dose: '0,75 ml',
          productTypeId: mixed[3].id,
          productTypeName: 'Solución tópica',
          canEdit: true,
          canDelete: true,
        },
      });
      await api
        .delete(`${route}/${lastMixed.id}`)
        .set('Authorization', otpActor)
        .query({ version: 1 })
        .expect(204);
      expect((await current()).body).toMatchObject({
        mixed: { id: firstMixed.id },
      });
      const editMixed = () =>
        api.put(`${route}/${firstMixed.id}`).set('Authorization', otpActor);
      await editMixed()
        .send({ ...mixture, version: 1, dose: '1 ml' })
        .expect(200);
      await editMixed()
        .send({ ...mixture, version: 2, type: 'EXTERNAL' })
        .expect(400);
      await editMixed()
        .send({
          ...mixture,
          version: 2,
          type: 'EXTERNAL',
          productTypeId: external[0].id,
        })
        .expect(200);
      expect((await current()).body).toMatchObject({
        internal: { id: created.id },
        external: {
          id: firstMixed.id,
          type: 'EXTERNAL',
          productTypeId: external[0].id,
        },
        mixed: null,
      });
      const postMixedWithLabel = () =>
        post(769)
          .field(
            'data',
            JSON.stringify({
              ...mixture,
              appliedOn: '2025-05-01',
              nextDoseDate: '2099-02-20',
            }),
          )
          .attach('label', png, {
            filename: 'mixta.png',
            contentType: 'image/png',
          });
      const transferredMixed = (await postMixedWithLabel().expect(201))
        .body as { id: string };
      const expectedMixed = {
        id: transferredMixed.id,
        type: 'MIXED',
        dose: '0,75 ml',
        hasLabel: true,
        productTypeId: mixed[3].id,
        productTypeName: 'Solución tópica',
      };
      await postMixedWithLabel()
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject(expectedMixed);
        });
      await api
        .get(route)
        .set('Authorization', otpActor)
        .query({ limit: 1 })
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({ items: [expectedMixed] });
        });
      expect((await current()).body).toMatchObject({ mixed: expectedMixed });
      const expectedWeights = {
        currentWeightKg: importedKg,
        items: [
          { source: 'DEWORMING', date: data.appliedOn, weightKg: importedKg },
          { source: 'INITIAL', weightKg: 12 },
          { source: 'DEWORMING', date: older.appliedOn, weightKg: 18 },
        ],
      };
      await getWeights()
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject(expectedWeights);
        });

      const before = new Date('2099-02-05T15:00:00.000Z');
      await storage.publishDue(created.id, before);
      await storage.publishDue(created.id, before);
      expect(
        await rows.notices.countDocuments({
          type: 'ANIMAL_DEWORMING_REMINDER',
        }),
      ).toBe(1);
      const previousNotice = (await rows.notices
        .findOne({ dewormingRecordId: created.id })
        .lean()
        .exec()) as NotificationRecord | null;
      if (!previousNotice) throw new Error('Expected the old owner reminder');
      const period = await rows.periods
        .findOne({ animalId, ownerId: otpActor, status: 'ACTIVE' })
        .lean()
        .exec();
      if (!period) throw new Error('Expected the active owner period');
      const archive = {
        id: id(765),
        animalId,
        ownerId: otpActor,
        recipientId: otpOther,
        periodId: period.id,
        transferId: id(766),
        ownershipVersion: period.ownershipVersion,
      };
      const historical = `/animal-ownership-history/${period.id}/deworming/${created.id}`;
      const cut = await storage.prepareTransfer(archive, {
        bucket: 'example',
        expectedBucketOwner: '123456789012',
        retainUntil: '2100-01-01T00:00:00.000Z',
      });
      const archivedPrefix = `users/${otpActor}/animals/${animalId}/ownership-archives/${archive.id}/desparasitacion/${created.id}/`;
      const recipientPrefix = `users/${otpOther}/animals/${animalId}/desparasitacion/${created.id}/`;
      expect(copy).toHaveBeenCalledWith(
        expect.stringContaining(sourcePrefix),
        expect.objectContaining({ versionId: 'original-version' }),
        [
          expect.stringContaining(archivedPrefix),
          expect.stringContaining(recipientPrefix),
        ],
        expect.any(Object),
      );
      const at = '2099-02-06T15:00:00.000Z';
      const rollback = new Error('test rollback');
      await expect(
        connection.transaction(async (session) => {
          await storage.commitTransfer(cut, archive, at, session, connection);
          throw rollback;
        }),
      ).rejects.toBe(rollback);
      await api.get(detailPath).set('Authorization', otpActor).expect(200);
      await api.get(historical).set('Authorization', otpActor).expect(404);

      await connection.transaction(async (session) => {
        await storage.commitTransfer(cut, archive, at, session, connection);
        await weights.captureForPeriod(archive, at, session, connection);
        await rows.periods
          .updateOne(
            { id: period.id },
            { $set: { status: 'CLOSED', archiveId: archive.id, endedAt: at } },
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
      await api.get(detailPath).set('Authorization', otpActor).expect(403);
      const mixedDetail = `${route}/${transferredMixed.id}`;
      await api
        .get(mixedDetail)
        .set('Authorization', otpOther)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject(expectedMixed);
        });
      expect((await current(otpOther)).body).toMatchObject({
        mixed: expectedMixed,
      });
      await api
        .get(
          `/animal-ownership-history/${period.id}/deworming/${transferredMixed.id}`,
        )
        .set('Authorization', otpActor)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            ...expectedMixed,
            readOnly: true,
            canEdit: false,
            canDelete: false,
          });
        });
      await getWeights().expect(403);
      await getWeights(otpOther)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject(expectedWeights);
        });
      await expect(
        weights.historical(otpActor, period.id, { limit: 50 }),
      ).resolves.toMatchObject(expectedWeights);
      await api
        .get(detailPath)
        .set('Authorization', otpOther)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            id: created.id,
            version: 2,
            hasLabel: true,
            productTypeId: internal[0].id,
            readOnly: false,
          }),
        );
      await api
        .get(`${detailPath}/label/download-url`)
        .set('Authorization', otpOther)
        .expect(200);
      expect(sign).toHaveBeenLastCalledWith(
        expect.stringContaining(recipientPrefix),
        'recipient-version',
      );
      await api.get(historical).set('Authorization', otpOther).expect(404);
      await api
        .get(historical)
        .set('Authorization', otpActor)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            id: created.id,
            version: 1,
            hasLabel: true,
            productTypeName: 'Tableta o comprimido',
            readOnly: true,
          }),
        );
      await api
        .get(`${historical}/label/download-url`)
        .set('Authorization', otpActor)
        .expect(200);
      expect(sign).toHaveBeenLastCalledWith(
        expect.stringContaining(archivedPrefix),
        'archived-version',
      );
      await connection.transaction(async (session) => {
        await expect(
          storage.fencePush(
            previousNotice,
            before.toISOString(),
            session,
            connection,
          ),
        ).resolves.toBe(false);
      });
      const after = new Date('2099-02-11T15:00:00.000Z');
      await storage.publishDue(created.id, after);
      const next = (await rows.notices
        .findOne({ dewormingRecordId: created.id, userId: otpOther })
        .lean()
        .exec()) as NotificationRecord | null;
      expect(next).toMatchObject({
        animalId,
        type: 'ANIMAL_DEWORMING_REMINDER',
      });
      expect(
        await rows.outbox.countDocuments({
          pushProtocol: 'DEWORMING_REMINDER_V1',
        }),
      ).toBe(2);
      if (!next) throw new Error('Expected the new owner reminder');
      await connection.transaction(async (session) => {
        await expect(
          storage.fencePush(next, after.toISOString(), session, connection),
        ).resolves.toBe(true);
      });
      await storage.publishDue(
        transferredMixed.id,
        new Date('2099-02-19T15:00:00.000Z'),
      );
      expect(
        await rows.notices
          .findOne({ dewormingRecordId: transferredMixed.id })
          .lean()
          .exec(),
      ).toMatchObject({
        userId: otpOther,
        type: 'ANIMAL_DEWORMING_REMINDER',
        text: expect.stringContaining('desparasitación mixta') as unknown,
      });
    } finally {
      await app?.close();
      await fixture.close();
    }
  });
});
