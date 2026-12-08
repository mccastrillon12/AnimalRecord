import {
  type ExecutionContext,
  type INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { AnimalWeightsController } from '../../../src/app/animal/animal-weights.controller';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../../src/context/animal/application/animal-access-policy';
import { Animal } from '../../../src/context/animal/domain/animal';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { AnimalWriteCoordinator } from '../../../src/context/animal-transfer/application/animal-write-coordinator';
import { MongoAnimalWeights } from '../../../src/context/animal-weight/infrastructure/mongo-animal-weights';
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
        controllers: [AnimalWeightsController],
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

        await rows.animals
          .updateOne({ id: animalId }, { $set: { ownerId: otpOther } })
          .exec();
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
      } finally {
        await app.close();
      }
    } finally {
      await fixture.close();
    }
  });
});
