import {
  type ExecutionContext,
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { ClientSession, Connection } from 'mongoose';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { RegisteredGenealogy } from '../../src/context/animal-genealogy/application/registered-genealogy';
import { ManualGenealogyHistoryReader } from '../../src/context/animal-genealogy/application/manual-genealogy-history';
import { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { REGISTERED_GENEALOGY } from '../../src/context/animal-genealogy/domain/registered-genealogy';
import { MANUAL_GENEALOGY_HISTORY } from '../../src/context/animal-genealogy/domain/manual-genealogy-history';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../src/context/animal-transfer/application/animal-write-coordinator';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { RegisteredGenealogyController } from '../../src/app/animal-genealogy/registered-genealogy.controller';
import { ManualGenealogyHistoryController } from '../../src/app/animal-genealogy/manual-genealogy-history.controller';

const uuid = (n: number) =>
  `b1702e9e-690f-450a-baf5-${String(n).padStart(12, '0')}`;
const [mother, child, grandchild, foreign] = [
  uuid(1),
  uuid(2),
  uuid(3),
  uuid(4),
];
const periodId = uuid(10);
const at = '2026-11-28T20:05:00.000Z';
const endpoint = (animal: string, suffix = 'registered-links') =>
  `/animals/${animal}/genealogy/${suffix}`;

type Row = Record<string, unknown>;
function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([field, value]) => {
    if (field === '$or')
      return (value as Row[]).some((clause) => matches(row, clause));
    if (value && typeof value === 'object') {
      const predicate = value as { $in?: unknown[]; $gt?: string };
      if (predicate.$in) return predicate.$in.includes(row[field]);
      if (predicate.$gt)
        return typeof row[field] === 'string' && row[field] > predicate.$gt;
    }
    return row[field] === value;
  });
}

function collection(rows: Row[]) {
  const find = (filter: Row) => {
    const results = rows.filter((row) => matches(row, filter));
    return {
      sort: () => ({
        limit: (limit: number) => ({
          toArray: () =>
            Promise.resolve(
              results
                .sort((a, b) => String(a._id).localeCompare(String(b._id)))
                .slice(0, limit),
            ),
        }),
      }),
      toArray: () => Promise.resolve(results),
      [Symbol.asyncIterator]: () => {
        const iterator = results[Symbol.iterator]();
        return { next: () => Promise.resolve(iterator.next()) };
      },
    };
  };
  return {
    find,
    findOne: jest.fn((filter: Row) =>
      Promise.resolve(rows.find((row) => matches(row, filter)) ?? null),
    ),
    insertOne: (row: Row) => Promise.resolve(rows.push(row)),
    insertMany: (page: Row[]) => Promise.resolve(rows.push(...page)),
  };
}

function fixture() {
  const animals = [
    {
      id: mother,
      name: 'Madera',
      code: 'AR-F001',
      sex: 'Hembra',
      ownerId: 'owner',
    },
    {
      id: child,
      name: 'Pino',
      code: 'AR-F002',
      sex: 'Macho',
      ownerId: 'owner',
    },
    {
      id: grandchild,
      name: 'Nogal',
      code: 'AR-F003',
      sex: 'Macho',
      ownerId: 'owner',
    },
    {
      id: foreign,
      name: 'Cedro',
      code: 'AR-F004',
      sex: 'Macho',
      ownerId: 'other',
      email: 'private@example.invalid',
    },
  ];
  const reserved = new Set<string>();
  const linkRows: Row[] = [];
  const pastRows: Row[] = [];
  const links = collection(linkRows);
  const history = collection(pastRows);
  const animalRows = collection(animals);
  const session = { inTransaction: () => true } as ClientSession;
  const orderWrite = jest.fn().mockResolvedValue({ modifiedCount: 1 });
  const connection = {
    transaction: (work: (session: ClientSession) => Promise<unknown>) =>
      work(session),
    db: {
      listCollections: () => ({
        toArray: () =>
          Promise.resolve([
            { name: 'animal_genealogy_registered_links', type: 'collection' },
          ]),
      }),
      collection: (name: string) => {
        if (name === 'animals') return animalRows;
        if (name === 'animal_genealogy_history') return history;
        return {
          ...links,
          listIndexes: () => ({
            toArray: () =>
              Promise.resolve([
                { key: { leftId: 1, _id: 1 } },
                { key: { rightId: 1, _id: 1 } },
              ]),
          }),
          updateOne: orderWrite,
        };
      },
    },
  } as unknown as Connection;
  const store = new MongoRegisteredGenealogy(connection);
  const owned = (animalId: string, actor: string) => {
    const animal = animals.find(
      (animal) => animal.id === animalId && animal.ownerId === actor,
    );
    if (!animal)
      throw new ForbiddenError('The animal does not belong to the user');
    return {
      sex: { value: animal.sex },
      code: { value: animal.code },
      name: { value: animal.name },
    };
  };
  const writes = {
    run: async (ids: string[], actor: string, work: () => Promise<unknown>) => {
      for (const id of ids) {
        owned(id, actor);
        if (reserved.has(id)) throw new ConflictError('Animal reserved');
      }
      return work();
    },
  };
  const cut = { periodId, animalId: child, capturedAt: at, ownerId: 'owner' };
  const historyStore = {
    findCut: (actor: string, period: string) =>
      Promise.resolve(
        actor === cut.ownerId && period === periodId ? cut : null,
      ),
  };
  return {
    store,
    writes,
    historyStore,
    session,
    connection,
    animals,
    reserved,
    orderWrite,
    lookup: animalRows.findOne,
    linkRows,
    owned,
  };
}

describe('Registered genealogy with the application HTTP routes and simulated Mongo', () => {
  let app: INestApplication<Server>;
  let f: ReturnType<typeof fixture>;
  beforeEach(async () => {
    f = fixture();
    const module = await Test.createTestingModule({
      controllers: [
        RegisteredGenealogyController,
        ManualGenealogyHistoryController,
      ],
      providers: [
        RegisteredGenealogy,
        { provide: ManualGenealogyHistoryReader, useValue: {} },
        { provide: REGISTERED_GENEALOGY, useValue: f.store },
        { provide: MANUAL_GENEALOGY_HISTORY, useValue: f.historyStore },
        { provide: AnimalWriteCoordinator, useValue: f.writes },
        {
          provide: AnimalAccessPolicy,
          useValue: {
            findOwnedAnimal: f.owned,
            findOwnedAnimals: (ids: string[], actor: string) =>
              new Map(ids.map((id) => [id, f.owned(id, actor)])),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user: { id: string };
          }>();
          const actor = req.headers.authorization?.split(' ')[1];
          if (!actor) throw new UnauthorizedException();
          req.user = { id: actor };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        transform: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  const get = (path: string, actor = 'owner') =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${actor}`);
  const link = (
    animal: string,
    relativeAnimalId: string,
    relationship: string,
  ) =>
    request(app.getHttpServer())
      .post(endpoint(animal))
      .set('Authorization', 'Bearer owner')
      .send({ relativeAnimalId, relationship });

  it('looks up the exact code with minimal data and rejects direct links to another owner', async () => {
    const path = endpoint(child, 'registered-animals');
    await request(app.getHttpServer())
      .get(path)
      .query({ code: 'AR-F004' })
      .expect(401);
    await get(path, 'other').query({ code: 'AR-F004' }).expect(403);
    await get(path).query({ code: 'AR-F00' }).expect(400);
    await get(path).query({ code: ' ar-f004 ' }).expect(200, {
      id: foreign,
      name: 'Cedro',
      code: 'AR-F004',
      sameOwner: false,
    });
    expect(f.lookup).toHaveBeenCalledWith(
      { code: 'AR-F004' },
      expect.objectContaining({
        projection: { _id: 0, id: 1, name: 1, code: 1, ownerId: 1 },
      }),
    );
    await link(child, foreign, 'SIBLING').expect(403);
    expect(f.linkRows).toHaveLength(0);
  });

  it('uses a single link and displays inverse parental and symmetric relationships', async () => {
    await link(child, mother, 'MOTHER').expect(201);
    await link(mother, child, 'CHILD').expect(200);
    await link(child, grandchild, 'SIBLING').expect(201);
    await link(grandchild, child, 'SIBLING').expect(200);
    await link(mother, mother, 'PARTNER').expect(400);
    expect(f.linkRows).toHaveLength(2);
    expect((await get(endpoint(mother)).expect(200)).body).toMatchObject({
      items: [{ relativeAnimalId: child, relationship: 'CHILD' }],
    });
    const { items } = (await get(endpoint(child)).expect(200)).body as {
      items: Array<{ relativeAnimalId: string; relationship: string }>;
    };
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          relativeAnimalId: mother,
          relationship: 'MOTHER',
        }),
        expect.objectContaining({
          relativeAnimalId: grandchild,
          relationship: 'SIBLING',
        }),
      ]),
    );
  });

  it('blocks cycles and relationship writes during either animal’s reservation', async () => {
    await link(mother, child, 'CHILD').expect(201);
    await link(child, grandchild, 'CHILD').expect(201);
    await link(grandchild, mother, 'CHILD').expect(409);
    expect(f.orderWrite).toHaveBeenCalledWith(
      { _id: 'GRAPH_TOPOLOGY' },
      { $inc: { revision: 1 } },
      { session: f.session },
    );
    f.reserved.add(grandchild);
    await link(mother, grandchild, 'SIBLING').expect(409);
    expect(f.linkRows).toHaveLength(2);
  });

  it('keeps the historical relationship and old name after a later change', async () => {
    await link(child, mother, 'MOTHER').expect(201);
    await f.store.captureForPeriod(
      {
        id: uuid(20),
        animalId: child,
        ownerId: 'owner',
        recipientId: 'other',
        periodId,
        transferId: uuid(30),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    f.animals[0].name = 'Madera actualizada';
    f.animals[1].ownerId = 'other';
    const historic = `/animal-ownership-history/${periodId}/genealogy/registered-links`;
    await get(historic, 'other').expect(404);
    await get(endpoint(child)).expect(403);
    expect((await get(historic).expect(200)).body).toMatchObject({
      readOnly: true,
      capturedAt: at,
      items: [{ relationship: 'MOTHER', animal: { name: 'Madera' } }],
    });
    expect(
      (await get(endpoint(child), 'other').expect(200)).body,
    ).toMatchObject({
      items: [
        { relationship: 'MOTHER', animal: { name: 'Madera actualizada' } },
      ],
    });
  });
});
