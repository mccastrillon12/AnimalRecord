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
import { ManualRelativePhotoController } from '../../src/app/animal-genealogy/manual-relative-photo.controller';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import { AnimalGenealogy } from '../../src/context/animal-genealogy/application/animal-genealogy';
import { ManualRelativePhotos } from '../../src/context/animal-genealogy/application/manual-relative-photos';
import { ManualRelativeDetails } from '../../src/context/animal-genealogy/application/manual-relative-details';
import {
  MANUAL_PHOTO_STORAGE,
  MANUAL_PHOTO_MAX_BYTES,
  type ManualPhotoStorage,
} from '../../src/context/animal-genealogy/domain/manual-relative-photo';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelative,
  type ManualRelativeRecord,
  type ManualRelativeStore,
} from '../../src/context/animal-genealogy/domain/manual-relative';
import { AnimalWriteCoordinator } from '../../src/context/animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { ExternalServiceError } from '../../src/context/shared/domain/errors/ExternalServiceError';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';
import { REGISTERED_GENEALOGY } from '../../src/context/animal-genealogy/domain/registered-genealogy';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranch,
} from '../../src/context/animal-genealogy/domain/family-branch';

const animal = '740b6db8-bcb1-4534-8fdb-89f924ed16bd';
const otherAnimal = '5cf7bd4a-7a15-40ff-8e0e-4b5379ce0863';
const url = (id = animal) => `/animals/${id}/genealogy`;
const key = (i: number) =>
  `0aee1259-d265-4752-bc46-${String(i).padStart(12, '0')}`;
const photoUrl = (id: string) => `${url()}/manual-relatives/${id}/photo`;
const jpeg = Buffer.from('ffd8ffe000104a46494600010100000100010000ffd9', 'hex');

describe('Manual genealogy HTTP and ownership', () => {
  let app: INestApplication<Server>;
  let owner: string;
  let transferReserved: boolean;
  let rows: Map<string, ManualRelativeRecord>;
  let store: ManualRelativeStore;
  let sharedBranch: FamilyBranch | undefined;
  let hasConfirmedPartnerPair: jest.MockedFunction<
    (animalId: string, partnerId: string) => Promise<boolean>
  >;
  let storage: {
    write: jest.MockedFunction<ManualPhotoStorage['write']>;
    download: jest.MockedFunction<ManualPhotoStorage['download']>;
  };

  beforeEach(async () => {
    owner = 'owner';
    transferReserved = false;
    rows = new Map();
    sharedBranch = undefined;
    hasConfirmedPartnerPair = jest.fn().mockResolvedValue(false);
    const assertOwner = (animalId: string, actor: string) => {
      if (actor !== (animalId === animal ? owner : 'owner'))
        throw new ForbiddenError('The animal does not belong to the user');
    };
    store = {
      find(animalId, id) {
        const row = rows.get(id);
        return Promise.resolve(row?.animalId === animalId ? row : null);
      },
      creatorId: (row) => Promise.resolve(row.createdByUserId ?? null),
      tutorName: (id) =>
        Promise.resolve(id === 'owner' ? 'Tutor inicial' : null),
      updateProfile(current, profile, createdByUserId) {
        const saved = {
          ...current,
          ...profile,
          ...(createdByUserId && { createdByUserId }),
        };
        rows.set(saved._id, saved);
        return Promise.resolve(saved);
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
      replacePhoto(animalId, id, expected, photo) {
        const row = rows.get(id);
        if (
          row?.animalId !== animalId ||
          (row.photo?.revision ?? '0') !== expected
        )
          return Promise.resolve(false);
        rows.set(id, { ...row, photo });
        return Promise.resolve(true);
      },
    };
    storage = {
      write: jest.fn().mockResolvedValue('s3-version-1'),
      download: jest.fn().mockResolvedValue({
        downloadUrl: 'https://example.invalid/signed',
        expiresIn: 300,
      }),
    };
    const module = await Test.createTestingModule({
      controllers: [AnimalGenealogyController, ManualRelativePhotoController],
      providers: [
        AnimalGenealogy,
        ManualRelativePhotos,
        ManualRelativeDetails,
        { provide: MANUAL_RELATIVE_STORE, useValue: store },
        {
          provide: FAMILY_BRANCH_STORE,
          useValue: {
            findReadable: (animalId: string, id: string) =>
              Promise.resolve(
                sharedBranch?.id === id &&
                  sharedBranch.children.some((child) => child.id === animalId)
                  ? sharedBranch
                  : null,
              ),
            removeManualRelative: (animalId: string, relativeId: string) => {
              if (rows.get(relativeId)?.animalId === animalId)
                rows.delete(relativeId);
              return Promise.resolve();
            },
          },
        },
        {
          provide: REGISTERED_GENEALOGY,
          useValue: {
            hasConfirmedPartnerPair,
            findConnectedAnimalSummaries: (ids: string[]) =>
              Promise.resolve(ids.map((id) => ({ id }))),
          },
        },
        { provide: MANUAL_PHOTO_STORAGE, useValue: storage },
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

  it('reads the retained manual parent from a child branch using the original tree and photo', async () => {
    const { id } = (
      await post(94)
        .send({ relationship: 'PARTNER', name: 'Athena' })
        .expect(201)
    ).body as ManualRelative;
    await photo(id, 95).expect(200);
    rows.get(id)!.detachedPartner = true;
    sharedBranch = {
      id: key(96),
      root: { id, type: 'MANUAL', name: 'Athena', treeAnimalId: animal },
      partner: null,
      children: [
        { id: otherAnimal, type: 'REGISTERED', name: 'Pelos', parentIds: [id] },
      ],
      revision: 2,
    };
    await request(app.getHttpServer())
      .get(`${url(otherAnimal)}/manual-relatives/${id}`)
      .set('Authorization', 'Bearer owner')
      .query({ familyBranchId: sharedBranch.id })
      .expect(200)
      .expect(({ body }) =>
        expect(body).toMatchObject({
          id,
          name: 'Athena',
          treeAnimalId: animal,
          readOnly: true,
          photoUrl: 'https://example.invalid/signed',
        }),
      );
    await request(app.getHttpServer())
      .get(`${url(otherAnimal)}/manual-relatives/${id}`)
      .set('Authorization', 'Bearer owner')
      .query({ familyBranchId: key(97) })
      .expect(404);
  });

  it('switches manual age modes and preserves a range when editing other fields', async () => {
    const estimate = {
      unknownBirthDate: true,
      approximateAgeMinMonths: 0,
      approximateAgeMaxMonths: 6,
    };
    await post(93)
      .send({
        relationship: 'SIBLING',
        name: 'Nube',
        ...estimate,
        birthDate: '2020-01-01',
      })
      .expect(400);
    const saved = await post(93)
      .send({ relationship: 'SIBLING', name: 'Nube', ...estimate })
      .expect(201);
    expect(saved.body).toMatchObject({ relationship: 'SIBLING', ...estimate });
    const { id } = saved.body as ManualRelative;
    const path = `${url()}/manual-relatives/${id}`;
    const edit = () =>
      request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer owner');
    expect(
      (await edit().send({ name: 'Nube mayor' }).expect(200)).body,
    ).toMatchObject(estimate);
    const exact = await edit().send({ birthDate: '2020-01-01' }).expect(200);
    expect(exact.body).toMatchObject({ birthDate: '2020-01-01' });
    expect(exact.body).not.toHaveProperty('approximateAgeMinMonths');
    const estimated = await edit().send(estimate).expect(200);
    expect(estimated.body).toMatchObject(estimate);
    expect(estimated.body).not.toHaveProperty('birthDate');
    expect((await get('owner', animal).expect(200)).body).toMatchObject({
      items: [{ id, ...estimate }],
    });
    Object.assign(rows.get(id)!, {
      unknownBirthDate: undefined,
      approximateAgeMinMonths: undefined,
      approximateAgeMaxMonths: undefined,
      approximateAgeMonths: 12,
    });
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer owner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          unknownBirthDate: true,
          approximateAgeMinMonths: 12,
          approximateAgeMaxMonths: 12,
        });
      });
  });

  it('edits only profile fields, clears optional data and retains the creator after transfer', async () => {
    const created = await post(91)
      .send({
        relationship: 'MOTHER',
        name: 'Lila',
        birthDate: '2019-01-01',
        sex: 'FEMALE',
        isAlive: false,
        deathDate: '2023-01-01',
      })
      .expect(201);
    const { id } = created.body as ManualRelative;
    const relativeUrl = `${url()}/manual-relatives/${id}`;
    const edit = (actor = 'owner') =>
      request(app.getHttpServer())
        .patch(relativeUrl)
        .set('Authorization', `Bearer ${actor}`);
    await edit().send({ birthDate: '2020-02-30' }).expect(400);
    await edit().send({ deathDate: '2018-01-01' }).expect(400);
    await edit().send({ anchorId: otherAnimal }).expect(400);
    await edit().send({ isAlive: true, deathDate: '2024-01-01' }).expect(400);
    transferReserved = true;
    await edit().send({ name: 'Lila mayor' }).expect(409);
    transferReserved = false;
    const edited = await edit()
      .send({ name: ' Lila mayor ', birthDate: null, sex: null, isAlive: true })
      .expect(200);
    expect(edited.body).toMatchObject({
      id,
      name: 'Lila mayor',
      relationship: 'MOTHER',
      anchorId: animal,
      isAlive: true,
    });
    expect(edited.body).not.toHaveProperty('birthDate');
    expect(edited.body).not.toHaveProperty('deathDate');
    expect(edited.body).not.toHaveProperty('sex');
    expect(edited.body).not.toHaveProperty('createdByUserId');
    owner = 'newOwner';
    await edit().send({ name: 'Otro nombre' }).expect(403);
    await request(app.getHttpServer())
      .get(relativeUrl)
      .set('Authorization', 'Bearer owner')
      .expect(403);
    const detail = await request(app.getHttpServer())
      .get(relativeUrl)
      .set('Authorization', 'Bearer newOwner')
      .expect(200);
    expect(detail.body).toMatchObject({
      readOnly: false,
      tutorName: 'Tutor inicial',
      name: 'Lila mayor',
    });
    await edit('newOwner').send({ birthDate: '2019-02-03' }).expect(200);
    await photo(id, 92, '"0"', 'newOwner').expect(200);
    await request(app.getHttpServer())
      .get(relativeUrl)
      .set('Authorization', 'Bearer newOwner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          id,
          readOnly: false,
          tutorName: 'Tutor inicial',
          birthDate: '2019-02-03',
          photoUrl: 'https://example.invalid/signed',
        });
      });
    expect(rows.get(id)?.createdByUserId).toBe('owner');
  });

  it('allows editing a legacy relative with unknown creator without changing its attribution', async () => {
    const created = await post(93)
      .send({ relationship: 'CHILD', name: 'Lila' })
      .expect(201);
    const { id } = created.body as ManualRelative;
    delete rows.get(id)!.createdByUserId;
    owner = 'newOwner';
    const relativeUrl = `${url()}/manual-relatives/${id}`;
    await request(app.getHttpServer())
      .patch(relativeUrl)
      .set('Authorization', 'Bearer newOwner')
      .send({ name: 'Lila mayor' })
      .expect(200);
    await request(app.getHttpServer())
      .get(relativeUrl)
      .set('Authorization', 'Bearer newOwner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          name: 'Lila mayor',
          readOnly: false,
          tutorName: null,
        });
      });
    expect(rows.get(id)).not.toHaveProperty('createdByUserId');
  });

  const photo = (
    relativeId: string,
    index: number,
    expected = '"0"',
    actor = 'owner',
    file = jpeg,
  ) =>
    request(app.getHttpServer())
      .put(photoUrl(relativeId))
      .set('Authorization', `Bearer ${actor}`)
      .set('Idempotency-Key', key(index))
      .set('If-Match', expected)
      .attach('file', file, {
        filename: 'photo.jpg',
        contentType: 'image/jpeg',
      });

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

  it('rejects a UI branch ID and links a manual child using the saved partner ID', async () => {
    const familyBranchId = key(99);
    const partner = {
      name: 'Alba',
      sex: 'FEMALE',
      birthDate: '2020-05-18',
      isAlive: true,
      relationship: 'PARTNER',
    };
    await post(1)
      .send({ ...partner, familyBranchId })
      .expect(400);
    expect(rows.size).toBe(0);
    const created = await post(1).send(partner).expect(201);
    const child = {
      name: 'Pino',
      sex: 'MALE',
      birthDate: '2026-10-15',
      isAlive: true,
      relationship: 'CHILD',
    };
    await post(2)
      .send({ ...child, familyBranchId })
      .expect(400);
    expect(rows.size).toBe(1);
    await post(2)
      .send({ ...child, familyPartnerId: familyBranchId })
      .expect(409);
    const partnerId = (created.body as ManualRelative).id;
    await post(2)
      .send({ ...child, familyPartnerId: partnerId })
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          anchorId: animal,
          familyPartnerId: partnerId,
          relationship: 'CHILD',
        });
      });
  });

  it('adds a manual mother under an existing manual child', async () => {
    const result = await post(1)
      .send({ name: 'Pino', relationship: 'CHILD' })
      .expect(201);
    const childId = (result.body as ManualRelative).id;
    await post(2)
      .send({
        name: 'Alba',
        sex: 'FEMALE',
        relationship: 'MOTHER',
        anchorId: childId,
      })
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          anchorId: childId,
          relationship: 'MOTHER',
        });
      });
    expect(rows.get(childId)).toMatchObject({
      anchorId: animal,
      relationship: 'CHILD',
    });
  });

  it('keeps multiple manual children grouped under their particular pair', async () => {
    const first = await post(1)
      .send({ relationship: 'PARTNER', name: 'Alba' })
      .expect(201);
    const second = await post(2)
      .send({ relationship: 'PARTNER', name: 'Nube' })
      .expect(201);
    const firstId = (first.body as ManualRelative).id;
    const secondId = (second.body as ManualRelative).id;
    const input = {
      relationship: 'CHILD',
      name: 'Pino',
      familyPartnerId: firstId,
    };
    const created = await post(3).send(input).expect(201);
    await post(3).send(input).expect(200, created.body);
    await post(3)
      .send({ ...input, familyPartnerId: secondId })
      .expect(409);
    await post(4)
      .send({ ...input, name: 'Olmo' })
      .expect(201);
    await post(5)
      .send({ ...input, name: 'Cedro', familyPartnerId: secondId })
      .expect(201);
    await post(6)
      .send({ ...input, name: 'Roble', familyPartnerId: secondId })
      .expect(201);
    const { items } = (await get().expect(200)).body as {
      items: ManualRelative[];
    };
    expect(
      items
        .filter((item) => item.familyPartnerId === firstId)
        .map((item) => item.name)
        .sort(),
    ).toEqual(['Olmo', 'Pino']);
    expect(
      items
        .filter((item) => item.familyPartnerId === secondId)
        .map((item) => item.name)
        .sort(),
    ).toEqual(['Cedro', 'Roble']);
    expect(rows.size).toBe(6);
    expect(hasConfirmedPartnerPair).not.toHaveBeenCalled();
  });

  it('requires the requested registered partner to be confirmed and keeps the manual child in its tree', async () => {
    const input = {
      relationship: 'CHILD',
      name: 'Nogal',
      familyPartnerId: otherAnimal,
    };
    await post(1).send(input).expect(409);
    await post(1)
      .send({ ...input, familyPartnerId: animal })
      .expect(400);
    await post(1)
      .send({ ...input, relationship: 'PARTNER' })
      .expect(400);
    hasConfirmedPartnerPair.mockResolvedValue(true);
    await post(1)
      .send(input)
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          anchorId: animal,
          familyPartnerId: otherAnimal,
        });
      });
    expect(hasConfirmedPartnerPair).toHaveBeenLastCalledWith(
      animal,
      otherAnimal,
    );
    await get('owner', otherAnimal).expect(200, {
      animalId: otherAnimal,
      items: [],
    });
  });

  it('associates a child through the partner node within a manual branch', async () => {
    const anchor = await post(1)
      .send({ relationship: 'SIBLING', name: 'Nube' })
      .expect(201);
    const anchorId = (anchor.body as ManualRelative).id;
    const partner = await post(2)
      .send({ anchorId, relationship: 'PARTNER', name: 'Alba' })
      .expect(201);
    const familyPartnerId = (partner.body as ManualRelative).id;
    await post(3)
      .send({ relationship: 'CHILD', name: 'Pino', familyPartnerId })
      .expect(409);
    await post(3)
      .send({ anchorId, relationship: 'CHILD', name: 'Pino', familyPartnerId })
      .expect(201);
    await post(4)
      .send({
        anchorId: familyPartnerId,
        relationship: 'CHILD',
        name: 'Olmo',
        familyPartnerId: anchorId,
      })
      .expect(201);
  });

  it.each([
    { name: '  ' },
    { birthDate: '2023-02-29' },
    { deathDate: '2020-07-07' },
    { birthDate: '2020-01-01', isAlive: false, deathDate: '2019-12-31' },
    { sex: null },
    { profilePictureUrl: 'https://example.invalid/image.jpg' },
    {
      unknownBirthDate: true,
      approximateAgeMinMonths: 8,
      approximateAgeMaxMonths: 6,
    },
    {
      unknownBirthDate: true,
      approximateAgeMinMonths: -1,
      approximateAgeMaxMonths: 6,
    },
    { unknownBirthDate: true, approximateAgeMinMonths: 0 },
    { approximateAgeMinMonths: 0, approximateAgeMaxMonths: 6 },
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

  it('allows the current owner to remove a relative and retry while keeping other trees private', async () => {
    const created = await post(1)
      .send({ relationship: 'CHILD', name: 'Lilo' })
      .expect(201);
    const id = (created.body as ManualRelative).id;
    const remove = (animalId: string, token: string) =>
      request(app.getHttpServer())
        .delete(`${url(animalId)}/manual-relatives/${id}`)
        .set('Authorization', `Bearer ${token}`);

    await remove(animal, 'newOwner').expect(403);
    await remove(otherAnimal, 'owner').expect(204);
    expect(rows.has(id)).toBe(true);
    transferReserved = true;
    await remove(animal, 'owner').expect(409);
    transferReserved = false;
    await remove(animal, 'owner').expect(204);
    await remove(animal, 'owner').expect(204);
    expect(rows.has(id)).toBe(false);
    await request(app.getHttpServer())
      .get(`${photoUrl(id)}/download-url`)
      .set('Authorization', 'Bearer owner')
      .expect(404);
  });

  it('writes and reads a versioned photo, preserving the source reference on replacement', async () => {
    const created = await post(1)
      .send({ name: 'Madera', relationship: 'MOTHER' })
      .expect(201);
    const relativeId = (created.body as ManualRelative).id;
    const first = await photo(relativeId, 2).expect(200);
    const { photoRevision } = first.body as { photoRevision: string };
    const source = `users/owner/animals/${animal}/genealogy/${relativeId}/photos/${photoRevision}`;
    expect(storage.write).toHaveBeenCalledWith(
      source,
      jpeg,
      expect.objectContaining({
        contentType: 'image/jpeg',
        expectedRevision: '0',
      }),
    );
    await photo(relativeId, 2).expect(200, first.body);
    await photo(
      relativeId,
      2,
      '"0"',
      'owner',
      Buffer.concat([jpeg, Buffer.from('other')]),
    ).expect(409);
    expect(storage.write).toHaveBeenCalledTimes(1);
    const tree = await get().expect(200);
    expect(tree.body).toMatchObject({
      items: [{ id: relativeId, photoRevision }],
    });
    expect(
      (tree.body as { items: ManualRelative[] }).items[0],
    ).not.toHaveProperty('photo');
    await request(app.getHttpServer())
      .get(`${photoUrl(relativeId)}/download-url`)
      .set('Authorization', 'Bearer owner')
      .expect(200, {
        downloadUrl: 'https://example.invalid/signed',
        expiresIn: 300,
        photoRevision,
      });
    expect(storage.download).toHaveBeenCalledWith(source, 's3-version-1');

    storage.write.mockResolvedValueOnce('s3-version-2');
    await photo(relativeId, 3, `"${photoRevision}"`).expect(200);
    await photo(relativeId, 2).expect(409);
    expect(storage.write).toHaveBeenCalledTimes(2);
    expect(storage.write.mock.calls[1][0]).not.toBe(source);
    expect(rows.get(relativeId)?.photo?.versionId).toBe('s3-version-2');
  });

  it('rejects foreign, reserved, false format and oversized uploads before S3', async () => {
    const created = await post(1)
      .send({ name: 'Madera', relationship: 'MOTHER' })
      .expect(201);
    const relativeId = (created.body as ManualRelative).id;
    await photo(relativeId, 2, '"0"', 'newOwner').expect(403);
    await photo(relativeId, 2, '"0"', 'owner', Buffer.from('<html>')).expect(
      400,
    );
    await photo(
      relativeId,
      2,
      '"0"',
      'owner',
      Buffer.alloc(MANUAL_PHOTO_MAX_BYTES + 1),
    ).expect(413);
    transferReserved = true;
    await photo(relativeId, 2).expect(409);
    expect(storage.write).not.toHaveBeenCalled();
  });

  it('preserves the current photo on S3 failure and denies live downloads by the former owner', async () => {
    const created = await post(1)
      .send({ name: 'Madera', relationship: 'MOTHER' })
      .expect(201);
    const relativeId = (created.body as ManualRelative).id;
    const first = await photo(relativeId, 2).expect(200);
    const { photoRevision } = first.body as { photoRevision: string };
    storage.write.mockRejectedValueOnce(
      new ExternalServiceError('Photo verification failed'),
    );
    await photo(relativeId, 3, `"${photoRevision}"`).expect(502);
    expect(rows.get(relativeId)?.photo?.revision).toBe(photoRevision);
    await photo(relativeId, 3, `"${photoRevision}"`).expect(200);
    owner = 'newOwner';
    await request(app.getHttpServer())
      .get(`${photoUrl(relativeId)}/download-url`)
      .set('Authorization', 'Bearer owner')
      .expect(403);
    await request(app.getHttpServer())
      .get(`${photoUrl(relativeId)}/download-url`)
      .set('Authorization', 'Bearer newOwner')
      .expect(409);
    expect(storage.download).not.toHaveBeenCalled();
  });
});
