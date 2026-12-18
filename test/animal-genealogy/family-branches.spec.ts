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
import {
  AnimalFamilyBranchesController,
  AnimalFamilyBranchHistoryController,
} from '../../src/app/animal-genealogy/animal-family-branches.controller';
import { AnimalGenealogyController } from '../../src/app/animal-genealogy/animal-genealogy.controller';
import { ConnectedGenealogyController } from '../../src/app/animal-genealogy/connected-genealogy.controller';
import { ManualRelativePhotoController } from '../../src/app/animal-genealogy/manual-relative-photo.controller';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { AnimalFamilyBranches } from '../../src/context/animal-genealogy/application/animal-family-branches';
import {
  GENEALOGY_REQUESTS,
  type FamilyParentRequests,
} from '../../src/context/animal-genealogy/domain/genealogy-request';
import { AnimalGenealogy } from '../../src/context/animal-genealogy/application/animal-genealogy';
import { ConnectedGenealogy } from '../../src/context/animal-genealogy/application/connected-genealogy';
import { ManualRelativeDetails } from '../../src/context/animal-genealogy/application/manual-relative-details';
import { ManualRelativePhotos } from '../../src/context/animal-genealogy/application/manual-relative-photos';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranch,
} from '../../src/context/animal-genealogy/domain/family-branch';
import { MANUAL_GENEALOGY_HISTORY } from '../../src/context/animal-genealogy/domain/manual-genealogy-history';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelativeProfile,
  type ManualRelativeRecord,
} from '../../src/context/animal-genealogy/domain/manual-relative';
import { MANUAL_PHOTO_STORAGE } from '../../src/context/animal-genealogy/domain/manual-relative-photo';
import {
  REGISTERED_GENEALOGY,
  type RegisteredGenealogyLink,
} from '../../src/context/animal-genealogy/domain/registered-genealogy';
import { MongoFamilyBranches } from '../../src/context/animal-genealogy/infrastructure/mongo-family-branches';
import type { MongoManualRelatives } from '../../src/context/animal-genealogy/infrastructure/mongo-manual-relatives';
import type { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../src/context/animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';

const uuid = (suffix: number) =>
  '34ab30aa-edb0-4a1a-b0b3-' + String(suffix).padStart(12, '0');
const [thor, mango, luna, foreign, period] = [
  uuid(1),
  uuid(2),
  uuid(3),
  uuid(4),
  uuid(5),
];
const path = (animal = thor) =>
  '/animals/' + animal + '/genealogy/family-branches';
const historyPath =
  '/animal-ownership-history/' + period + '/genealogy/family-branches';
type Row = Record<string, unknown>;
type AuthRequest = {
  headers: { authorization?: string };
  user: { id: string };
};

function values(row: unknown, parts: string[]): unknown[] {
  if (!parts.length) return [row];
  if (Array.isArray(row))
    return (row as unknown[]).flatMap((item) => values(item, parts));
  if (!row || typeof row !== 'object') return [];
  return values((row as Row)[parts[0]], parts.slice(1));
}

function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([key, required]) => {
    if (key === '$or')
      return (required as Row[]).some((clause) => matches(row, clause));
    return values(row, key.split('.')).some((value) => {
      if (required && typeof required === 'object' && '$gt' in required)
        return (
          typeof value === 'string' &&
          typeof required.$gt === 'string' &&
          value > required.$gt
        );
      if (required && typeof required === 'object' && '$in' in required)
        return (required.$in as unknown[]).includes(value);
      if (required && typeof required === 'object' && '$ne' in required)
        return required.$ne !== value;
      return value === required;
    });
  });
}

function fixture() {
  const collections = new Map<string, Row[]>();
  const manuals = new Map<string, ManualRelativeRecord>();
  const links = new Map<string, RegisteredGenealogyLink>();
  const session = { inTransaction: () => true } as ClientSession;
  function rows(name: string) {
    const existing = collections.get(name);
    if (existing) return existing;
    const list: Row[] = [];
    collections.set(name, list);
    return list;
  }
  const db = {
    listCollections: () => ({
      toArray: () =>
        Promise.resolve(
          [...collections.keys()].map((name) => ({ name, type: 'collection' })),
        ),
    }),
    createCollection: (name: string) => Promise.resolve(rows(name)),
    collection: (name: string) => ({
      listIndexes: () => ({ toArray: () => Promise.resolve([]) }),
      createIndex: jest.fn().mockResolvedValue('index'),
      findOne: (filter: Row) =>
        Promise.resolve(
          structuredClone(
            rows(name).find((row) => matches(row, filter)) ?? null,
          ),
        ),
      find: (filter: Row) => ({
        toArray: () =>
          Promise.resolve(
            structuredClone(rows(name).filter((row) => matches(row, filter))),
          ),
        sort: () => ({
          limit: (count: number) => ({
            toArray: () =>
              Promise.resolve(
                structuredClone(
                  rows(name)
                    .filter((row) => matches(row, filter))
                    .sort((left, right) =>
                      (left._id as string).localeCompare(right._id as string),
                    )
                    .slice(0, count),
                ),
              ),
          }),
        }),
      }),
      insertOne: (row: Row) =>
        Promise.resolve(rows(name).push(structuredClone(row))),
      insertMany: (batch: Row[]) =>
        Promise.resolve(rows(name).push(...structuredClone(batch))),
      replaceOne: (filter: Row, replacement: Row) => {
        const list = rows(name);
        const index = list.findIndex((row) => matches(row, filter));
        if (index === -1) return Promise.resolve({ modifiedCount: 0 });
        list[index] = { _id: list[index]._id, ...structuredClone(replacement) };
        return Promise.resolve({ modifiedCount: 1 });
      },
      updateOne: (
        filter: Row,
        mutation: { $unset: Row; $inc: Record<string, number> },
      ) => {
        const row = rows(name).find((item) => matches(item, filter));
        if (!row) return Promise.resolve({ modifiedCount: 0 });
        for (const key of Object.keys(mutation.$unset)) delete row[key];
        for (const [key, step] of Object.entries(mutation.$inc))
          row[key] = Number(row[key]) + step;
        return Promise.resolve({ modifiedCount: 1 });
      },
    }),
  };
  const connection = {
    db,
    transaction: async (run: (session: ClientSession) => Promise<unknown>) => {
      const snapshots = [collections, manuals, links].map((map) =>
        structuredClone([...map]),
      );
      try {
        return await run(session);
      } catch (error) {
        collections.clear();
        manuals.clear();
        links.clear();
        for (const [id, row] of snapshots[0] as [string, Row[]][])
          collections.set(id, row);
        for (const [id, row] of snapshots[1] as [
          string,
          ManualRelativeRecord,
        ][])
          manuals.set(id, row);
        for (const [id, row] of snapshots[2] as [
          string,
          RegisteredGenealogyLink,
        ][])
          links.set(id, row);
        throw error;
      }
    },
  } as unknown as Connection;
  const saveLinks = jest.fn((items: RegisteredGenealogyLink[]) => {
    for (const link of items) links.set(link._id, link);
    return Promise.resolve();
  });
  const registered = {
    visibleOwnerNames: () => Promise.resolve(new Map()),
    connectedSiblingParents: () => Promise.resolve([]),
    saveFamilyLinksInTransaction: saveLinks,
    lockTopology: () => Promise.resolve(),
    assertSameSpecies: () => Promise.resolve(),
    confirmedParentIds: (childId: string) =>
      Promise.resolve(
        [...links.values()]
          .filter((link) => link.kind === 'PARENT' && link.rightId === childId)
          .map((link) => link.leftId),
      ),
    hasConfirmedConnection: (from: string, to: string) =>
      Promise.resolve(
        rows('animal_genealogy_family_branches').some((row) => {
          const branch = row as unknown as FamilyBranch;
          return (
            !branch.partnershipEnded &&
            [from, to].every(
              (id) => id === branch.root.id || id === branch.partner?.id,
            )
          );
        }),
      ),
    findConnectedAnimalSummaries: (ids: string[]) =>
      Promise.resolve(
        ids.map((id) => ({ id, name: 'Registro', code: 'AR-F001' })),
      ),
  } as unknown as MongoRegisteredGenealogy;
  const retire = jest.fn((row: ManualRelativeRecord) => {
    manuals.set(row._id, { ...row, removedAt: new Date().toISOString() });
    for (const child of manuals.values())
      if (child.animalId === row.animalId && child.familyPartnerId === row._id)
        delete child.familyPartnerId;
    return Promise.resolve();
  });
  const manual = {
    lockTree: jest.fn().mockResolvedValue(undefined),
    find: (animalId: string, id: string) => {
      const row = manuals.get(id);
      return Promise.resolve(
        row?.animalId === animalId && !row.removedAt ? row : null,
      );
    },
    findSummaries: (ids: readonly string[]) =>
      Promise.resolve(
        [...manuals.values()].filter(
          (row) => ids.includes(row._id) && !row.removedAt,
        ),
      ),
    creatorId: (row: ManualRelativeRecord) =>
      Promise.resolve(row.createdByUserId ?? null),
    tutorName: () => Promise.resolve('Tutor inicial'),
    updateProfile: (
      row: ManualRelativeRecord,
      profile: ManualRelativeProfile,
    ) => {
      const saved = { ...row, ...profile };
      manuals.set(row._id, saved);
      return Promise.resolve(saved);
    },
    replacePhoto: (
      animalId: string,
      id: string,
      _expected: string,
      photo: ManualRelativeRecord['photo'],
    ) => {
      const row = manuals.get(id);
      if (row?.animalId !== animalId) return Promise.resolve(false);
      manuals.set(id, { ...row, photo });
      return Promise.resolve(true);
    },
    retire,
    addFamilyRelative: (row: ManualRelativeRecord) =>
      Promise.resolve(manuals.set(row._id, row)),
    linkFamilyChildren: (_root: string, ids: string[], partnerId: string) => {
      for (const id of ids) manuals.get(id)!.familyPartnerId = partnerId;
      return Promise.resolve();
    },
  } as unknown as MongoManualRelatives;
  const store = new MongoFamilyBranches(connection, registered, manual);
  const animals = new Map(
    [thor, mango, luna, foreign].map((id, index) => [
      id,
      {
        owner: id === foreign ? 'visitor' : 'owner',
        name: { value: ['Thor', 'Mango', 'Luna', 'Otro'][index] },
        sex: { value: index < 2 ? 'Macho' : 'Hembra' },
        code: { value: 'AR-F00' + String(index + 1) },
      },
    ]),
  );
  const own = (animalId: string, actor: string) => {
    const animal = animals.get(animalId);
    if (!animal || animal.owner !== actor)
      throw new ForbiddenError('The animal does not belong to the user');
    return animal;
  };
  return {
    dates: rows('animals'),
    store,
    applyCompletion: jest.fn<
      ReturnType<FamilyParentRequests['applyCompletion']>,
      Parameters<FamilyParentRequests['applyCompletion']>
    >((_actor, change) => store.apply(change)),
    connection,
    session,
    manuals,
    links,
    saveLinks,
    retire,
    manual,
    registered,
    branches: rows('animal_genealogy_family_branches'),
    photos: {
      write: jest.fn().mockResolvedValue('version-1'),
      download: jest.fn().mockResolvedValue({
        downloadUrl: 'https://example.invalid/child',
        expiresIn: 300,
      }),
    },
    access: {
      findOwnedAnimal: own,
      findOwnedAnimals: (ids: string[], actor: string) =>
        new Map(ids.map((id) => [id, own(id, actor)])),
    },
    writes: {
      run: (ids: string[], actor: string, work: () => Promise<unknown>) => {
        ids.forEach((id) => own(id, actor));
        return work();
      },
    },
    history: {
      findCut: (actor: string, id: string) =>
        Promise.resolve(
          actor === 'owner' && id === period
            ? { animalId: thor, periodId: period }
            : null,
        ),
    },
  };
}

describe('Family branches over HTTP using the application Mongo adapter', () => {
  let app: INestApplication<Server>;
  let f: ReturnType<typeof fixture>;
  beforeEach(async () => {
    f = fixture();
    const module = await Test.createTestingModule({
      controllers: [
        AnimalFamilyBranchesController,
        AnimalFamilyBranchHistoryController,
        AnimalGenealogyController,
        ConnectedGenealogyController,
        ManualRelativePhotoController,
      ],
      providers: [
        AnimalFamilyBranches,
        AnimalGenealogy,
        ConnectedGenealogy,
        ManualRelativeDetails,
        ManualRelativePhotos,
        { provide: FAMILY_BRANCH_STORE, useValue: f.store },
        {
          provide: GENEALOGY_REQUESTS,
          useValue: { applyCompletion: f.applyCompletion },
        },
        { provide: MANUAL_GENEALOGY_HISTORY, useValue: f.history },
        { provide: AnimalAccessPolicy, useValue: f.access },
        { provide: AnimalWriteCoordinator, useValue: f.writes },
        { provide: MANUAL_RELATIVE_STORE, useValue: f.manual },
        { provide: REGISTERED_GENEALOGY, useValue: f.registered },
        { provide: MANUAL_PHOTO_STORAGE, useValue: f.photos },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<AuthRequest>();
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
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => app.close());

  const post = (key: number, url = path(), actor = 'owner') =>
    request(app.getHttpServer())
      .post(url)
      .set('Authorization', 'Bearer ' + actor)
      .set('Idempotency-Key', uuid(key));
  const get = (url = path(), actor = 'owner') =>
    request(app.getHttpServer())
      .get(url)
      .set('Authorization', 'Bearer ' + actor);
  const manual = (name: string) => ({ type: 'MANUAL', details: { name } });
  const registered = (animalId: string) => ({ type: 'REGISTERED', animalId });
  const branchOf = (response: request.Response) =>
    response.body as FamilyBranch;
  const withUnknownSex = (branch: FamilyBranch): FamilyBranch => ({
    ...branch,
    root: { ...branch.root, sex: null },
    partner: branch.partner && { ...branch.partner, sex: null },
    children: branch.children.map((child) => ({ ...child, sex: null })),
  });

  it('shows a manual child’s edited profile and creator through authorized trees only', async () => {
    const birthDate = '2022-05-06';
    const branch = branchOf(
      await post(91)
        .send({
          child: {
            type: 'MANUAL',
            details: {
              name: 'Lilo',
              birthDate,
              sex: 'FEMALE',
              isAlive: false,
              deathDate: '2024-01-10',
            },
          },
        })
        .expect(201),
    );
    const [child] = branch.children;
    expect(child.birthDate).toBe(birthDate);
    const relativePath = (animal: string) =>
      `/animals/${animal}/genealogy/manual-relatives/${child.id}`;
    await request(app.getHttpServer())
      .put(relativePath(thor) + '/photo')
      .set('Authorization', 'Bearer owner')
      .set('Idempotency-Key', uuid(92))
      .set('If-Match', '"0"')
      .attach('file', Buffer.from([0xff, 0xd8, 0xff]), 'lilo.jpeg')
      .expect(200);

    const connected = `/animals/${foreign}/genealogy/connected/${thor}`;
    const scope = { familyBranchId: branch.id };
    await get(relativePath(foreign), 'visitor').query(scope).expect(404);
    await get(connected + '/manual-relatives/' + child.id, 'visitor')
      .query(scope)
      .expect(404);
    expect(f.photos.download).not.toHaveBeenCalled();

    await f.store.confirmPartner(
      branch,
      {
        ...branch,
        partner: { id: foreign, name: 'Otro', type: 'REGISTERED' },
        children: [
          {
            id: child.id,
            type: 'MANUAL',
            name: child.name,
            parentIds: [thor, foreign],
          },
        ],
        revision: branch.revision + 1,
      },
      [],
      f.session,
    );
    const patch = (actor: string) =>
      request(app.getHttpServer())
        .patch(relativePath(thor))
        .set('Authorization', `Bearer ${actor}`);
    await patch('visitor').send({ name: 'Otro' }).expect(403);
    const updated = { name: 'Lilo mayor', birthDate: '2022-05-12' };
    await patch('owner')
      .send(updated)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ ...updated, id: child.id });
      });
    const directTree = await get(path(foreign), 'visitor').expect(200);
    expect(directTree.body).toMatchObject({
      items: [
        {
          children: [{ id: child.id, ...updated, parentIds: [thor, foreign] }],
        },
      ],
    });
    const connectedTree = await get(connected, 'visitor')
      .query({ section: 'family-branches' })
      .expect(200);
    expect(connectedTree.body).toMatchObject({
      items: [{ children: [{ id: child.id, ...updated }] }],
    });

    const details = {
      id: child.id,
      ...updated,
      tutorName: 'Tutor inicial',
      treeAnimalId: thor,
      sex: 'FEMALE',
      isAlive: false,
      deathDate: '2024-01-10',
      photoUrl: 'https://example.invalid/child',
      photoExpiresIn: 300,
    };
    expect(
      (await get(relativePath(foreign), 'visitor').query(scope).expect(200))
        .body,
    ).toMatchObject({ ...details, readOnly: true });
    expect(
      (
        await get(connected + '/manual-relatives/' + child.id, 'visitor')
          .query(scope)
          .expect(200)
      ).body,
    ).toMatchObject({ ...details, readOnly: true });
    expect((await get(relativePath(thor)).expect(200)).body).toMatchObject({
      ...details,
      readOnly: false,
    });
    expect(f.photos.download).toHaveBeenCalledWith(
      `users/owner/animals/${thor}/genealogy/${child.id}/photos/${f.manuals.get(child.id)?.photo?.revision}`,
      'version-1',
    );
    await get(relativePath(foreign), 'visitor').expect(404);
    await get(relativePath(thor), 'visitor').query(scope).expect(403);
    const stored = f.branches.find((row) => row._id === branch.id)!;
    [stored.root, stored.partner] = [stored.partner, stored.root];
    stored.children = [
      {
        id: child.id,
        name: child.name,
        type: 'MANUAL',
        treeAnimalId: thor,
        parentIds: [thor, foreign],
      },
    ];
    expect(
      (await get(relativePath(foreign), 'visitor').query(scope).expect(200))
        .body,
    ).toMatchObject({ ...details, readOnly: true });
    stored.partner = null;
    stored.children = [
      { id: child.id, name: child.name, type: 'MANUAL', parentIds: [thor] },
    ];
    await get(relativePath(foreign), 'visitor').query(scope).expect(404);
    await get(connected + '/manual-relatives/' + child.id, 'visitor')
      .query(scope)
      .expect(404);
    expect(f.photos.download).toHaveBeenCalledTimes(4);
  });

  it('persists two independent blue slots and only links the selected branch when completed', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: manual('Lilo') })
        .expect(201),
    );
    const first = branchOf(
      await post(11, path() + '/' + initial.id + '/children')
        .send(registered(mango))
        .expect(201),
    );
    const second = branchOf(
      await post(12)
        .send({ child: manual('Mía') })
        .expect(201),
    );
    expect(first.id).not.toBe(second.id);
    expect(first.partner).toBeNull();
    expect(first.children.map(({ name }) => name)).toEqual(['Lilo', 'Mango']);
    const complete = path() + '/' + first.id + '/partner';
    const filled = branchOf(
      await post(13, complete).send(registered(luna)).expect(201),
    );
    expect(filled.children).toEqual(
      first.children.map((child) => ({ ...child, parentIds: [thor, luna] })),
    );
    expect(filled.partner?.id).toBe(luna);
    await post(13, complete).send(registered(luna)).expect(200, filled);
    await post(14, complete).send(manual('Otra')).expect(409);
    expect(f.manuals.get(first.children[0].id)?.familyPartnerId).toBe(luna);
    expect(
      f.manuals.get(second.children[0].id)?.familyPartnerId,
    ).toBeUndefined();
    expect(
      [...f.links.values()].map(({ leftId, rightId }) => [leftId, rightId]),
    ).toEqual([
      [thor, mango],
      [luna, mango],
    ]);
    expect((await get(path(mango)).expect(200)).body).toEqual({
      items: [withUnknownSex(filled)],
    });
    expect((await get(path(luna)).expect(200)).body).toEqual({
      items: [withUnknownSex(filled)],
    });
    const { items } = (await get().expect(200)).body as {
      items: FamilyBranch[];
    };
    expect(items).toContainEqual(withUnknownSex(filled));
    expect(items).toContainEqual(withUnknownSex(second));
    await get(path(), 'visitor').expect(403);
    await post(15, path() + '/' + second.id + '/partner')
      .send(registered(foreign))
      .expect(403);
    expect((await get().expect(200)).body).toEqual({ items });
  });

  it('creates pending consent for an external child only once when completing the branch', async () => {
    const branch = branchOf(await post(93).send({}).expect(201));
    const stored = f.branches.find((row) => row._id === branch.id)!;
    stored.children = [
      {
        id: foreign,
        type: 'REGISTERED',
        name: 'Pelos',
        parentIds: [thor],
      },
    ];
    const url = path() + '/' + branch.id + '/partner';
    const response = branchOf(
      await post(94, url).send(manual('Athena')).expect(201),
    );
    expect(response.children[0].parentIds).toEqual([thor]);
    const [[actor, change, children]] = f.applyCompletion.mock.calls;
    expect(actor).toBe('owner');
    expect(change.branch.id).toBe(branch.id);
    expect(children).toEqual([foreign]);
    await post(94, url).send(manual('Athena')).expect(200, response);
    expect(f.applyCompletion).toHaveBeenCalledTimes(1);
  });

  it('replays initial creation, fills a branch with a manual partner, and keeps its archived cut', async () => {
    const created = branchOf(await post(10).send({}).expect(201));
    const childPath = path() + '/' + created.id + '/children';
    const open = branchOf(
      await post(11, childPath).send(manual('Lilo')).expect(201),
    );
    await f.store.captureForPeriod(
      {
        id: uuid(71),
        animalId: thor,
        ownerId: 'owner',
        recipientId: 'visitor',
        periodId: period,
        transferId: uuid(72),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    const closed = branchOf(
      await post(12, path() + '/' + created.id + '/partner')
        .send(manual('Luna'))
        .expect(201),
    );
    expect(closed.partner).toMatchObject({ type: 'MANUAL', name: 'Luna' });
    expect(f.manuals.get(open.children[0].id)?.familyPartnerId).toBe(
      closed.partner?.id,
    );
    await post(10).send({}).expect(200, created);
    await post(10)
      .send({ child: manual('Otro') })
      .expect(409);
    await get(historyPath).expect(200, {
      items: [open],
      animalId: thor,
      periodId: period,
      readOnly: true,
    });
    await get(historyPath, 'visitor').expect(404);
  });

  it('adds current life dates to an existing registered branch and preserves them at transfer', async () => {
    const created = branchOf(
      await post(10)
        .send({ child: { type: 'REGISTERED', animalId: mango } })
        .expect(201),
    );
    expect(created.children[0]).not.toHaveProperty('birthDate');
    const child = {
      id: mango,
      birthDate: '2022-10-04',
      ownerId: 'owner',
      isActive: false,
      deactivationReason: 'Fallecimiento del paciente',
      deathDate: '2025-01-15',
    };
    f.dates.push(child);
    await get()
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: FamilyBranch[] };
        expect(items[0].children[0]).toEqual({
          ...created.children[0],
          sex: null,
          birthDate: '2022-10-04',
          isAlive: false,
          deathDate: '2025-01-15',
        });
      });
    await f.store.captureForPeriod(
      {
        id: uuid(71),
        animalId: thor,
        ownerId: 'owner',
        recipientId: 'visitor',
        periodId: period,
        transferId: uuid(72),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    child.birthDate = '2022-10-05';
    child.deathDate = '2025-02-15';
    await get(historyPath)
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: FamilyBranch[] };
        expect(items[0].children[0].birthDate).toBe('2022-10-04');
        expect(items[0].children[0].deathDate).toBe('2025-01-15');
      });
  });

  it('blocks live edits while the slot is reserved and keeps pending consent out of history', async () => {
    const branch = branchOf(
      await post(10)
        .send({ child: manual('Lilo') })
        .expect(201),
    );
    const candidate = { id: luna, type: 'REGISTERED' as const, name: 'Luna' };
    const pending = {
      requestId: uuid(70),
      candidate,
      expiresAt: '2099-01-01T00:00:00.000Z',
    };
    await f.store.reservePartner(branch, pending, f.session);
    const reserved = await f.store.find(thor, branch.id);
    expect(reserved).toMatchObject({
      partner: null,
      pendingPartner: pending,
      revision: 2,
    });
    const listed = await get().expect(200);
    expect(listed.body).toMatchObject({
      items: [{ id: branch.id, pendingPartner: pending, partner: null }],
    });
    await post(11, path() + '/' + branch.id + '/children')
      .send(manual('Mía'))
      .expect(409);
    await expect(
      f.store.removeManualRelative(thor, branch.children[0].id),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(f.retire).not.toHaveBeenCalled();
    await f.store.captureForPeriod(
      {
        id: uuid(71),
        animalId: thor,
        ownerId: 'owner',
        recipientId: 'visitor',
        periodId: period,
        transferId: uuid(72),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    const snapshot = (await f.store.listArchived(period, 10))[0];
    expect(snapshot.children).toEqual(branch.children);
    expect(snapshot.pendingPartner).toBeUndefined();
    await f.store.releasePartner(branch.id, uuid(19), f.session);
    expect((await f.store.find(thor, branch.id))?.pendingPartner).toEqual(
      pending,
    );
    await f.store.releasePartner(branch.id, pending.requestId, f.session);
    const open = await f.store.find(thor, branch.id);
    expect(open?.pendingPartner).toBeUndefined();
    await f.store.reservePartner(open!, pending, f.session);
    const toConfirm = (await f.store.find(thor, branch.id))!;
    const completed = {
      ...branch,
      partner: candidate,
      children: branch.children.map((child) => ({
        ...child,
        parentIds: [thor, luna],
      })),
      revision: toConfirm.revision + 1,
    };
    await f.store.confirmPartner(toConfirm, completed, [], f.session);
    expect(f.manuals.get(branch.children[0].id)?.familyPartnerId).toBe(luna);
    await get().expect(200, { items: [withUnknownSex(completed)] });
    expect((await f.store.listArchived(period, 10))[0]).toEqual(snapshot);
  });

  it('rolls back the branch when a registered link cannot be added', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: manual('Lilo') })
        .expect(201),
    );
    f.saveLinks.mockRejectedValueOnce(
      new ConflictError('Existing parent outside the branch'),
    );
    const append = path() + '/' + initial.id + '/children';
    await post(11, append).send(registered(mango)).expect(409);
    await get().expect(200, { items: [withUnknownSex(initial)] });
    await post(11, append).send(registered(mango)).expect(201);
  });

  it('keeps a detached parent out when another child is added to the same branch', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: registered(mango) })
        .expect(201),
    );
    const family = path() + '/' + initial.id;
    const paired = branchOf(
      await post(11, family + '/partner')
        .send(registered(luna))
        .expect(201),
    );
    const detached = [...f.links.values()].find(
      ({ leftId }) => leftId === thor,
    )!;
    f.links.delete(detached._id);
    await f.store.apply({
      operationId: uuid(100),
      fingerprint: 'removed',
      previous: paired,
      branch: {
        ...paired,
        children: [{ ...paired.children[0], parentIds: [luna] }],
        revision: paired.revision + 1,
      },
      registeredLinks: [],
    });
    const extended = branchOf(
      await post(12, family + '/children')
        .send(manual('Lilo'))
        .expect(201),
    );
    expect(extended.children[0].parentIds).toEqual([luna]);
    expect(f.links.has(detached._id)).toBe(false);
    expect(f.links.size).toBe(1);
  });

  it('reopens a legacy ended branch, keeps two confirmed parents and adds a new child via the same ID', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: registered(mango) })
        .expect(201),
    );
    const family = path() + '/' + initial.id;
    const paired = branchOf(
      await post(11, family + '/partner')
        .send(registered(luna))
        .expect(201),
    );
    await f.store.apply({
      operationId: uuid(100),
      fingerprint: 'legacy-ended',
      previous: paired,
      branch: {
        ...paired,
        partnershipEnded: true,
        revision: paired.revision + 1,
      },
      registeredLinks: [],
    });
    const { items } = (await get().expect(200)).body as {
      items: FamilyBranch[];
    };
    expect(items[0]).toMatchObject({
      id: initial.id,
      partner: null,
      children: [{ id: mango, parentIds: [thor, luna] }],
    });
    const added = branchOf(
      await post(12, family + '/children')
        .send(manual('Lilo'))
        .expect(201),
    );
    const replacement = branchOf(
      await post(13, family + '/partner')
        .send(manual('Mía'))
        .expect(201),
    );
    expect(replacement).toMatchObject({
      id: initial.id,
      partner: { name: 'Mía' },
      children: [
        { id: mango, parentIds: [thor, luna] },
        { id: added.children[1].id },
      ],
    });
    expect(f.links.size).toBe(2);
    await post(12, family + '/children')
      .send(manual('Lilo'))
      .expect(200, added);
  });

  it('keeps manual child photos and links each child only when its replacement invitation is approved', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: manual('Lilo') })
        .expect(201),
    );
    const branch = branchOf(
      await post(11, path() + '/' + initial.id + '/children')
        .send(manual('Mía'))
        .expect(201),
    );
    const [lilo, mia] = branch.children;
    const photo = {
      ownerId: 'owner',
      versionId: 'version-1',
      revision: uuid(81),
      expectedRevision: '0',
      contentType: 'image/jpeg' as const,
      checksum: 'checksum',
      size: 3,
    };
    f.manuals.get(lilo.id)!.photo = photo;
    const approvedPartner: FamilyBranch = {
      ...branch,
      partner: { id: foreign, name: 'Otro', type: 'REGISTERED' },
      confirmedPartnerRequestId: uuid(82),
      children: branch.children.map((member) => ({
        ...member,
        parentIds: [thor],
      })),
      revision: branch.revision + 1,
    };
    await f.store.confirmPartner(branch, approvedPartner, [], f.session);
    expect(f.manuals.get(lilo.id)?.familyPartnerId).toBeUndefined();
    const withLilo: FamilyBranch = {
      ...approvedPartner,
      children: [
        { ...lilo, parentIds: [thor, foreign] },
        { ...mia, parentIds: [thor] },
      ],
      revision: approvedPartner.revision + 1,
    };
    await f.store.confirmReplacementChild(
      approvedPartner,
      withLilo,
      lilo,
      [],
      f.session,
    );
    expect(f.manuals.get(lilo.id)).toMatchObject({
      familyPartnerId: foreign,
      photo,
    });
    expect(f.manuals.get(mia.id)?.familyPartnerId).toBeUndefined();
    await f.store.captureForPeriod(
      {
        id: uuid(71),
        animalId: thor,
        ownerId: 'owner',
        recipientId: 'visitor',
        periodId: period,
        transferId: uuid(72),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    const [snapshot] = await f.store.listArchived(period, 5);
    expect(snapshot.children).toEqual(withLilo.children);
    expect(snapshot.confirmedPartnerRequestId).toBeUndefined();
  });

  it('reopens the same partner slot and removes only the selected manual child with the prior cut preserved', async () => {
    const initial = branchOf(
      await post(10)
        .send({ child: manual('Lilo') })
        .expect(201),
    );
    const second = branchOf(
      await post(11)
        .send({ child: manual('Mía') })
        .expect(201),
    );
    const family = path() + '/' + initial.id;
    const filled = branchOf(
      await post(12, family + '/partner')
        .send(manual('Luna'))
        .expect(201),
    );
    const paired = branchOf(
      await post(13, family + '/children')
        .send(registered(mango))
        .expect(201),
    );
    const partnerId = filled.partner!.id;
    const childId = initial.children[0].id;
    await f.store.captureForPeriod(
      {
        id: uuid(71),
        animalId: thor,
        ownerId: 'owner',
        recipientId: 'visitor',
        periodId: period,
        transferId: uuid(72),
        ownershipVersion: 1,
      },
      f.session,
      f.connection,
    );
    f.retire.mockRejectedValueOnce(
      new ConflictError('Dependent manual relative'),
    );
    await expect(
      f.store.removeManualRelative(thor, partnerId),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await f.store.find(thor, initial.id)).toMatchObject(paired);

    await f.store.removeManualRelative(thor, partnerId);
    await f.store.removeManualRelative(thor, partnerId);
    expect(await f.store.find(thor, initial.id)).toEqual({
      ...paired,
      partner: null,
      children: paired.children.map((child) => ({
        ...child,
        parentIds: [thor],
      })),
      revision: paired.revision + 1,
    });
    expect(f.manuals.get(partnerId)?.removedAt).toBeDefined();
    expect(f.manuals.get(childId)?.familyPartnerId).toBeUndefined();
    expect(f.links.size).toBe(1);
    expect(await f.store.find(thor, second.id)).toEqual(second);
    expect(await f.store.listArchived(period, 10)).toContainEqual(paired);

    const withRegisteredPartner = branchOf(
      await post(14, family + '/partner')
        .send(registered(luna))
        .expect(201),
    );
    expect(withRegisteredPartner.children).toEqual(
      paired.children.map((child) => ({ ...child, parentIds: [thor, luna] })),
    );
    await f.store.removeManualRelative(thor, childId);
    expect(await f.store.find(thor, initial.id)).toMatchObject({
      ...withRegisteredPartner,
      children: [withRegisteredPartner.children[1]],
      revision: withRegisteredPartner.revision + 1,
    });
    expect(await f.store.listArchived(period, 10)).toContainEqual(paired);
  });
});
