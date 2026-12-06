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
import { CalendarController } from '../../src/app/calendar/calendar.controller';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import {
  calendarFields,
  calendarRange,
  calendarReminderJobs,
  type CalendarEventInput,
} from '../../src/context/calendar/domain/calendar-event';
import { MongoCalendarEvents } from '../../src/context/calendar/infrastructure/mongo-calendar-events';
import type { NotificationRecord } from '../../src/context/notification/domain/notification';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';

const uuid = (n: number) =>
  `df2300cc-c793-472e-b228-${String(n).padStart(12, '0')}`;
const [owner, other, thor, luna] = [uuid(1), uuid(2), uuid(3), uuid(4)];
const base = '/calendar/events';
const timed = {
  name: 'Consulta',
  allDay: false,
  startsAt: '2099-01-15T20:00:00.000Z',
  endsAt: '2099-01-15T21:00:00.000Z',
};
const allDay = {
  name: 'Cirugía',
  allDay: true,
  startDate: '2099-01-13',
  endDate: '2099-01-16',
};
type Row = Record<string, unknown>;
type Update = {
  $set?: Row;
  $unset?: Row;
  $inc?: Record<string, number>;
  $setOnInsert?: Row;
};
function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or')
      return (value as Row[]).some((term) => matches(row, term));
    if (key === '$and')
      return (value as Row[]).every((term) => matches(row, term));
    if (!value || typeof value !== 'object') return row[key] === value;
    const checks = value as {
      $exists?: boolean;
      $in?: unknown[];
      $gt?: string;
      $lt?: string;
      $lte?: string;
    };
    if (checks.$exists !== undefined) return key in row === checks.$exists;
    if (checks.$in) return checks.$in.includes(row[key]);
    const found = row[key];
    if (typeof found !== 'string') return false;
    if (checks.$gt !== undefined) return found > checks.$gt;
    if (checks.$lt !== undefined) return found < checks.$lt;
    return checks.$lte !== undefined && found <= checks.$lte;
  });
}

function fixture() {
  const tables = new Map<string, Row[]>([
    [
      'animals',
      [
        { id: thor, name: 'Thor', code: 'AR-F01', ownerId: owner },
        { id: luna, name: 'Luna', code: 'AR-F02', ownerId: owner },
      ],
    ],
    [
      'animal_ownership_controls',
      [
        { animalId: thor, ownerId: owner, ownershipVersion: 1 },
        { animalId: luna, ownerId: owner, ownershipVersion: 1 },
      ],
    ],
  ]);
  const table = (name: string) => tables.get(name)!;
  const indexes: string[] = [];
  const flags = { outboxError: false };
  const session = { inTransaction: () => true } as ClientSession;
  const connection = {
    transaction: async (work: (session: ClientSession) => Promise<unknown>) => {
      const snapshot = structuredClone(tables);
      try {
        return await work(session);
      } catch (error) {
        for (const [key, rows] of snapshot) tables.set(key, rows);
        throw error;
      }
    },
    db: {
      listCollections: () => ({
        toArray: () =>
          Promise.resolve(
            [...tables.keys()].map((name) => ({ name, type: 'collection' })),
          ),
      }),
      createCollection: (name: string) => Promise.resolve(tables.set(name, [])),
      collection: (name: string) => {
        const findOne = (filter: Row) =>
          table(name).find((row) => matches(row, filter));
        const update = (row: Row, change: Update) => {
          Object.assign(row, structuredClone(change.$set ?? {}));
          for (const field of Object.keys(change.$unset ?? {}))
            delete row[field];
          for (const [field, by] of Object.entries(change.$inc ?? {}))
            row[field] = Number(row[field] ?? 0) + by;
        };
        return {
          listIndexes: () => ({ toArray: () => Promise.resolve([]) }),
          createIndex: (_key: Row, options: { name: string }) =>
            Promise.resolve(indexes.push(options.name)),
          findOne: (filter: Row) =>
            Promise.resolve(structuredClone(findOne(filter) ?? null)),
          find: (filter: Row) => {
            let selection = table(name).filter((row) => matches(row, filter));
            const cursor = {
              sort: (by: Record<string, number>) => {
                selection.sort((a, b) =>
                  Object.entries(by).reduce(
                    (found, [key, direction]) =>
                      found ||
                      String(a[key]).localeCompare(String(b[key])) * direction,
                    0,
                  ),
                );
                return cursor;
              },
              project: () => cursor,
              limit: (count: number) => {
                selection = selection.slice(0, count);
                return cursor;
              },
              toArray: () => Promise.resolve(structuredClone(selection)),
            };
            return cursor;
          },
          insertOne: (row: Row) => {
            if (name === 'notification_outbox' && flags.outboxError)
              return Promise.reject(new Error('outbox unavailable'));
            return Promise.resolve(table(name).push(structuredClone(row)));
          },
          findOneAndUpdate: (filter: Row, change: Update) => {
            const row = findOne(filter);
            if (row) update(row, change);
            return Promise.resolve(structuredClone(row ?? null));
          },
          updateOne: (
            filter: Row,
            change: Update,
            options: { upsert?: boolean },
          ) => {
            const row = findOne(filter);
            if (row) update(row, change);
            if (!row && options.upsert)
              table(name).push(
                structuredClone({ ...filter, ...change.$setOnInsert }),
              );
            return Promise.resolve({
              matchedCount: Number(!!row),
              upsertedCount: Number(!row && !!options.upsert),
            });
          },
        };
      },
    },
  } as unknown as Connection;
  return {
    connection,
    session,
    table,
    indexes,
    flags,
    events: new MongoCalendarEvents(connection),
    access: {
      findWritableAnimals: (ids: string[], actor: string) => {
        if (
          ids.some(
            (id) =>
              !table('animals').some(
                (animal) => animal.id === id && animal.ownerId === actor,
              ),
          )
        )
          throw new ForbiddenError('The animal does not belong to the user');
        return Promise.resolve();
      },
    },
  };
}

describe('Calendar event routes and reminder persistence with simulated Mongo', () => {
  let app: INestApplication<Server>;
  let f: ReturnType<typeof fixture>;
  beforeEach(async () => {
    f = fixture();
    const module = await Test.createTestingModule({
      controllers: [CalendarController],
      providers: [
        { provide: MongoCalendarEvents, useValue: f.events },
        { provide: AnimalAccessPolicy, useValue: f.access },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<{
            user: { id: string };
            headers: { authorization?: string };
          }>();
          const id = req.headers.authorization?.split(' ')[1];
          if (!id) throw new UnauthorizedException();
          req.user = { id };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => app.close());

  const client = () => request(app.getHttpServer());
  const post = (key: number, actor = owner) =>
    client()
      .post(base)
      .auth(actor, { type: 'bearer' })
      .set('Idempotency-Key', uuid(key));
  const get = (url: string, actor = owner) =>
    client().get(url).auth(actor, { type: 'bearer' });
  const put = (url: string, actor = owner) =>
    client().put(url).auth(actor, { type: 'bearer' });
  const del = (url: string, actor = owner) =>
    client().delete(url).auth(actor, { type: 'bearer' });
  const bodyOf = (reply: request.Response) =>
    reply.body as {
      id: string;
      animalIds: string[];
      version: number;
      nextCursor?: string;
      items?: { id: string }[];
    };

  it('creates, replays, replaces and deletes a personal event with version checks', async () => {
    expect(
      f.indexes.some((name) =>
        name.toLowerCase().includes('calendar_reminders_due'),
      ),
    ).toBe(true);
    const input = {
      ...timed,
      notes: 'Llevar ficha',
      animalIds: [thor, luna, thor],
    };
    const initial = bodyOf(await post(10).send(input).expect(201));
    expect(initial).toMatchObject({
      version: 1,
      animalIds: [thor, luna],
      animals: [{ id: thor }, { id: luna }],
    });
    await post(10)
      .send({ ...input, animalIds: [luna, thor] })
      .expect(200, initial);
    await post(10)
      .send({ ...input, name: 'Otra' })
      .expect(409);
    const path = `${base}/${initial.id}`;
    await get(path, other).expect(404);
    await put(path, other)
      .send({ ...allDay, version: 1 })
      .expect(404);
    await del(path, other).query({ version: 1 }).expect(404);
    const changed = bodyOf(
      await put(path)
        .send({ ...allDay, version: 1 })
        .expect(200),
    );
    expect(changed).toMatchObject({
      id: initial.id,
      startDate: allDay.startDate,
      endDate: allDay.endDate,
      allDay: true,
      version: 2,
      animalIds: [],
    });
    expect(changed).not.toHaveProperty('startsAt');
    await put(path)
      .send({ ...timed, version: 1 })
      .expect(409);
    await del(path).query({ version: 1 }).expect(409);
    await del(path).query({ version: 2 }).expect(204);
    await del(path).query({ version: 2 }).expect(204);
    await get(path).expect(404);
    await post(10).send(input).expect(404);
  });

  it('lists intersecting events and binds the pagination cursor to the account and date range', async () => {
    const day = bodyOf(
      await post(11)
        .send({ ...allDay, timeZone: 'Pacific/Auckland' })
        .expect(201),
    );
    const hour = bodyOf(await post(12).send(timed).expect(201));
    await post(13)
      .send({
        ...timed,
        startsAt: '2099-01-16T05:00:00.000Z',
        endsAt: '2099-01-16T06:00:00.000Z',
      })
      .expect(201);
    const query = { from: '2099-01-15', to: '2099-01-16', limit: 1 };
    const page = bodyOf(await get(base).query(query).expect(200));
    expect(page.items?.map(({ id }) => id)).toEqual([day.id]);
    expect(page.nextCursor).toBeDefined();
    const next = { ...query, cursor: page.nextCursor };
    expect(
      bodyOf(await get(base).query(next).expect(200)).items?.map(
        ({ id }) => id,
      ),
    ).toEqual([hour.id]);
    await get(base, other).query(next).expect(400);
    await get(base)
      .query({ ...next, to: '2099-01-17' })
      .expect(400);
  });

  it('keeps the event with its creator and hides former ownership links even after the animal returns', async () => {
    await post(10, other)
      .send({ ...timed, animalIds: [thor] })
      .expect(403);
    await post(11)
      .send({ ...timed, animalIds: [luna, thor] })
      .expect(201)
      .then(async (reply) => {
        const path = `${base}/${bodyOf(reply).id}`;
        f.table('animals')[0].ownerId = f.table(
          'animal_ownership_controls',
        )[0].ownerId = other;
        f.table('animal_ownership_controls')[0].ownershipVersion = 2;
        expect(bodyOf(await get(path).expect(200)).animalIds).toEqual([luna]);
        await get(path, other).expect(404);
        f.table('animals')[0].ownerId = f.table(
          'animal_ownership_controls',
        )[0].ownerId = owner;
        f.table('animal_ownership_controls')[0].ownershipVersion = 3;
        expect(bodyOf(await get(path).expect(200)).animalIds).toEqual([luna]);
      });
  });

  it('rejects an unsupported interval, malformed dates and sharing fields', async () => {
    await post(11)
      .send({ ...timed, reminder: { enabled: true, daysBefore: [30] } })
      .expect(400);
    await post(12)
      .send({ ...allDay, startDate: '2099-02-30', endDate: '2099-03-01' })
      .expect(400);
    await post(13)
      .send({ ...timed, sharing: [] })
      .expect(400);
  });

  it('recovers a due reminder atomically, keeps one notice and suppresses stale push on edits or deletion', async () => {
    const scheduled = calendarFields({
      ...timed,
      reminder: { enabled: true, daysBefore: [1, 0] },
    });
    const prepare = () => Promise.resolve();
    const { event } = await f.events.create(
      owner,
      uuid(10),
      scheduled,
      [],
      prepare,
    );
    const at = '2099-01-14T15:00:00.000Z';
    expect(await f.events.due(at, 50)).toEqual([
      expect.objectContaining({ _id: event.id }),
    ]);
    f.flags.outboxError = true;
    await expect(f.events.publish(event.id, at)).rejects.toThrow(
      'outbox unavailable',
    );
    expect(f.table('notifications')).toHaveLength(0);
    f.flags.outboxError = false;
    await f.events.publish(event.id, at);
    await f.events.publish(event.id, at);
    expect(f.table('notification_outbox')).toHaveLength(1);
    const [notice] = f.table(
      'notifications',
    ) as unknown as NotificationRecord[];
    expect(notice).toMatchObject({
      userId: owner,
      calendarEventId: event.id,
      itemIds: [],
    });
    await expect(
      f.events.fencePush(notice, at, f.session, f.connection),
    ).resolves.toBe(true);
    const newDate = calendarFields({
      ...timed,
      startsAt: '2099-01-16T20:00:00.000Z',
      endsAt: '2099-01-16T21:00:00.000Z',
      reminder: { enabled: true, daysBefore: [1] },
    });
    await f.events.update(owner, event.id, 1, newDate, [], prepare);
    await expect(
      f.events.fencePush(notice, at, f.session, f.connection),
    ).resolves.toBe(false);
    await f.events.remove(owner, event.id, 2);
    await f.events.publish(event.id, '2099-01-15T15:00:00.000Z');
    expect(f.table('notifications')).toHaveLength(1);
  });
});

it('keeps civil dates across daylight saving, and schedules a morning event on its actual start', () => {
  const range = calendarRange('2026-03-08', '2026-03-09', 'America/New_York');
  expect(range).toMatchObject({
    since: '2026-03-08T05:00:00.000Z',
    until: '2026-03-09T04:00:00.000Z',
  });
  const input: CalendarEventInput = {
    ...timed,
    startsAt: '2026-03-08T12:00:00.000Z',
    endsAt: '2026-03-08T13:00:00.000Z',
    timeZone: 'America/New_York',
    reminder: { enabled: true, daysBefore: [1, 0] },
  };
  const jobs = calendarReminderJobs(uuid(20), calendarFields(input));
  expect(jobs.map(({ at, expiresAt }) => [at, expiresAt])).toEqual([
    ['2026-03-07T14:00:00.000Z', '2026-03-08T05:00:00.000Z'],
    ['2026-03-08T12:00:00.000Z', '2026-03-08T13:00:00.000Z'],
  ]);
});
