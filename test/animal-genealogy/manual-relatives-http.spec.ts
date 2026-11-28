import {
  type ExecutionContext,
  type INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { AnimalGenealogyController } from '../../src/app/animal-genealogy/animal-genealogy.controller';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import { AnimalGenealogy } from '../../src/context/animal-genealogy/application/animal-genealogy';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelative,
  type ManualRelativeRecord,
  type ManualRelativeStore,
} from '../../src/context/animal-genealogy/domain/manual-relative';
import { AnimalWriteCoordinator } from '../../src/context/animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';

const animal = '740b6db8-bcb1-4534-8fdb-89f924ed16bd';
const otherAnimal = '5cf7bd4a-7a15-40ff-8e0e-4b5379ce0863';
const url = (id = animal) => `/animals/${id}/genealogy`;
const key = (i: number) =>
  `0aee1259-d265-4752-bc46-${String(i).padStart(12, '0')}`;

describe('Manual genealogy HTTP and ownership', () => {
  let app: INestApplication<Server>;
  let owner: string;
  let transferReserved: boolean;
  let rows: Map<string, ManualRelativeRecord>;
  let store: ManualRelativeStore;

  beforeEach(async () => {
    owner = 'owner';
    transferReserved = false;
    rows = new Map();
    const assertOwner = (animalId: string, actor: string) => {
      if (actor !== (animalId === animal ? owner : 'owner'))
        throw new ForbiddenError('The animal does not belong to the user');
    };
    store = {
      find(animalId, id) {
        const row = rows.get(id);
        return Promise.resolve(row?.animalId === animalId ? row : null);
      },
      list(animalId, limit, after) {
        const page = [...rows.values()]
          .filter((r) => r.animalId === animalId && (!after || r._id > after))
          .sort((a, b) => a._id.localeCompare(b._id))
          .slice(0, limit);
        return Promise.resolve(page);
      },
      save(row) {
        const previous = rows.get(row._id);
        if (previous)
          return Promise.resolve({ record: previous, created: false });
        rows.set(row._id, row);
        return Promise.resolve({ record: row, created: true });
      },
    };
    const module = await Test.createTestingModule({
      controllers: [AnimalGenealogyController],
      providers: [
        AnimalGenealogy,
        { provide: MANUAL_RELATIVE_STORE, useValue: store },
        {
          provide: AnimalAccessPolicy,
          useValue: { findOwnedAnimal: assertOwner },
        },
        {
          provide: AnimalWriteCoordinator,
          useValue: {
            run: async (
              [id]: string[],
              actor: string,
              write: () => Promise<unknown>,
            ) => {
              assertOwner(id, actor);
              if (transferReserved) throw new ConflictError('Animal reserved');
              return write();
            },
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
          const token = req.headers.authorization;
          if (token === 'Bearer owner') req.user = { id: 'owner' };
          else if (token === 'Bearer newOwner') req.user = { id: 'newOwner' };
          else throw new UnauthorizedException();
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

  const get = (actor = 'owner', id = animal) =>
    request(app.getHttpServer())
      .get(url(id))
      .set('Authorization', `Bearer ${actor}`);
  const post = (index: number, id = animal, actor = 'owner') =>
    request(app.getHttpServer())
      .post(`${url(id)}/manual-relatives`)
      .set('Authorization', `Bearer ${actor}`)
      .set('Idempotency-Key', key(index));

  it('starts empty, creates a relative and only replays the same intent', async () => {
    await get().expect(200, { animalId: animal, items: [] });
    const input = { relationship: 'MOTHER', name: ' Madera ', sex: 'FEMALE' };
    const created = await post(1).send(input).expect(201);
    expect(created.headers['cache-control']).toBe('private, no-store');
    expect(created.body).toMatchObject({
      anchorId: animal,
      name: 'Madera',
      relationship: 'MOTHER',
      isAlive: true,
    });
    expect(created.body).not.toHaveProperty('fingerprint');
    await post(1)
      .send({ ...input, name: 'Madera', isAlive: true })
      .expect(200, created.body);
    await post(1)
      .send({ ...input, name: 'Otro' })
      .expect(409);
    expect(rows.size).toBe(1);
  });

  it('extends a manual branch and paginates within the requested tree', async () => {
    const first = await post(1)
      .send({ name: 'Madera', relationship: 'MOTHER' })
      .expect(201);
    const anchor = first.body as ManualRelative;
    const input = {
      anchorId: anchor.id,
      name: 'Nogal',
      relationship: 'FATHER',
    };
    await post(2, otherAnimal).send(input).expect(404);
    await post(2).send(input).expect(201);
    const page = await get().query({ limit: 1 }).expect(200);
    const firstPage = page.body as {
      items: ManualRelative[];
      nextCursor: string;
    };
    const next = await get()
      .query({ limit: 1, cursor: firstPage.nextCursor })
      .expect(200);
    const secondPage = next.body as { items: ManualRelative[] };
    expect(
      [...firstPage.items, ...secondPage.items].map((item) => item.name).sort(),
    ).toEqual(['Madera', 'Nogal']);
    expect(next.body).not.toHaveProperty('nextCursor');
    await get('owner', otherAnimal).expect(200, {
      animalId: otherAnimal,
      items: [],
    });
  });

  it.each([
    { name: '  ' },
    { birthDate: '2023-02-29' },
    { deathDate: '2020-07-07' },
    { birthDate: '2020-01-01', isAlive: false, deathDate: '2019-12-31' },
    { sex: null },
    { profilePictureUrl: 'https://example.invalid/image.jpg' },
  ])('rejects invalid manual details %j', async (invalid) => {
    await post(1)
      .send({ name: 'Madera', relationship: 'MOTHER', ...invalid })
      .expect(400);
    expect(rows.size).toBe(0);
  });

  it('checks the owner at read time, and reserves writes while a transfer runs', async () => {
    await request(app.getHttpServer()).get(url()).expect(401);
    await get('newOwner').expect(403);
    await post(1).send({ name: 'Madera', relationship: 'MOTHER' }).expect(201);
    transferReserved = true;
    await post(2).send({ name: 'Nogal', relationship: 'FATHER' }).expect(409);
    jest.spyOn(store, 'list').mockImplementationOnce(() => {
      owner = 'newOwner';
      return Promise.resolve([...rows.values()]);
    });
    await get().expect(403);
    await post(1).send({ name: 'Madera', relationship: 'MOTHER' }).expect(403);
    const current = await get('newOwner').expect(200);
    expect(current.body).toMatchObject({ items: [{ name: 'Madera' }] });
  });
});
