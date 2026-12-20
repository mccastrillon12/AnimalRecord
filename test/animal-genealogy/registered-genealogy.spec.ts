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
import { AnimalFamilyBranches } from '../../src/context/animal-genealogy/application/animal-family-branches';
import { ConnectedGenealogy } from '../../src/context/animal-genealogy/application/connected-genealogy';
import { GenealogyRequests } from '../../src/context/animal-genealogy/application/genealogy-requests';
import { ManualGenealogyHistoryReader } from '../../src/context/animal-genealogy/application/manual-genealogy-history';
import { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import { MongoFamilyBranches } from '../../src/context/animal-genealogy/infrastructure/mongo-family-branches';
import { MongoGenealogyRequests } from '../../src/context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import { MongoManualRelatives } from '../../src/context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { GENEALOGY_REQUESTS } from '../../src/context/animal-genealogy/domain/genealogy-request';
import {
  REGISTERED_GENEALOGY,
  registeredLink,
  type RegisteredGenealogyLinkView,
} from '../../src/context/animal-genealogy/domain/registered-genealogy';
import {
  FAMILY_BRANCH_COLLECTION,
  FAMILY_BRANCH_STORE,
  type FamilyBranch,
} from '../../src/context/animal-genealogy/domain/family-branch';
import { MANUAL_GENEALOGY_HISTORY } from '../../src/context/animal-genealogy/domain/manual-genealogy-history';
import { MANUAL_RELATIVE_STORE } from '../../src/context/animal-genealogy/domain/manual-relative';
import { AnimalAccessPolicy } from '../../src/context/animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../src/context/animal-transfer/application/animal-write-coordinator';
import { ForbiddenError } from '../../src/context/shared/domain/errors/ForbiddenError';
import { ManualRelativeDetails } from '../../src/context/animal-genealogy/application/manual-relative-details';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { RegisteredGenealogyController } from '../../src/app/animal-genealogy/registered-genealogy.controller';
import {
  AnimalFamilyBranchesController,
  FamilyChildRequestsController,
  FamilyCompletionRequestsController,
  FamilyPartnerRequestsController,
  FirstParentRequestsController,
} from '../../src/app/animal-genealogy/animal-family-branches.controller';
import { GenealogyRequestsController } from '../../src/app/animal-genealogy/genealogy-requests.controller';
import { ConnectedGenealogyController } from '../../src/app/animal-genealogy/connected-genealogy.controller';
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
const foreignPhotoKey = `users/other/animals/${foreign}/profile_1.jpeg`;
const storedForeignPhoto = `https://bucket.example/${foreignPhotoKey}`;
const signedPhoto = 'https://bucket.example/preview?signature=synthetic';

type Row = Record<string, unknown>;
type ConnectedPage = Awaited<ReturnType<ConnectedGenealogy['list']>>;

function values(row: unknown, parts: string[]): unknown[] {
  if (!parts.length) return [row];
  if (!row || typeof row !== 'object') return [undefined];
  const [key, ...rest] = parts;
  if (Array.isArray(row) && key !== '0')
    return (row as unknown[]).flatMap((item) => values(item, parts));
  return values((row as Row)[key], rest);
}

function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([field, value]) => {
    if (field === '$or')
      return (value as Row[]).some((clause) => matches(row, clause));
    if (field === '$and')
      return (value as Row[]).every((clause) => matches(row, clause));
    if (field === '$nor')
      return !(value as Row[]).some((clause) => matches(row, clause));
    return values(row, field.split('.')).some((actual) => {
      if (value && typeof value === 'object') {
        const predicate = value as {
          $in?: unknown[];
          $nin?: unknown[];
          $gt?: string;
          $ne?: unknown;
          $gte?: string;
          $lt?: string;
          $exists?: boolean;
          $lte?: string;
        };
        if (predicate.$exists !== undefined)
          return (actual !== undefined) === predicate.$exists;
        if (predicate.$in) return predicate.$in.includes(actual);
        if (predicate.$nin) return !predicate.$nin.includes(actual);
        if (predicate.$gt)
          return typeof actual === 'string' && actual > predicate.$gt;
        if (predicate.$lte)
          return typeof actual === 'string' && actual <= predicate.$lte;
        if (predicate.$ne !== undefined) return actual !== predicate.$ne;
        if (predicate.$gte && predicate.$lt)
          return (
            typeof actual === 'string' &&
            actual >= predicate.$gte &&
            actual < predicate.$lt
          );
      }
      return Array.isArray(actual) ? actual.includes(value) : actual === value;
    });
  });
}

function collection(rows: Row[]) {
  const find = (filter: Row) => {
    const results = rows.filter((row) => matches(row, filter));
    return {
      sort: (order: { code?: 1 }) => {
        const field = order.code ? 'code' : '_id';
        const ordered = results.sort((a, b) =>
          String(a[field]).localeCompare(String(b[field])),
        );
        return {
          toArray: () => Promise.resolve(ordered),
          limit: (limit: number) => ({
            toArray: () => Promise.resolve(ordered.slice(0, limit)),
          }),
        };
      },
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
    replaceOne: (filter: Row, replacement: Row) => {
      const index = rows.findIndex((row) => matches(row, filter));
      if (index >= 0) rows[index] = { _id: rows[index]._id, ...replacement };
      return Promise.resolve({ modifiedCount: Number(index >= 0) });
    },
    deleteOne: (filter: Row) => {
      const index = rows.findIndex((row) => matches(row, filter));
      if (index !== -1) rows.splice(index, 1);
      return Promise.resolve({ deletedCount: Number(index !== -1) });
    },
    deleteMany: (filter: Row) => {
      const retained = rows.filter((row) => !matches(row, filter));
      const deletedCount = rows.length - retained.length;
      rows.splice(0, rows.length, ...retained);
      return Promise.resolve({ deletedCount });
    },
  };
}

function fixture() {
  const animals = [
    {
      id: mother,
      name: 'Madera',
      code: 'AR-F001',
      species: 'GATO',
      sex: 'Hembra',
      ownerId: 'owner',
    },
    {
      id: child,
      name: 'Pino',
      code: 'AR-F002',
      species: 'CAT',
      sex: 'Macho',
      ownerId: 'owner',
    },
    {
      id: grandchild,
      name: 'Nogal',
      code: 'AR-F003',
      species: 'CAT',
      sex: 'Macho',
      ownerId: 'owner',
    },
    {
      id: foreign,
      name: 'Cedro',
      code: 'AR-F004',
      species: 'GATO',
      sex: 'Macho',
      ownerId: 'other',
      email: 'private@example.invalid',
      birthDate: '2022-08-10',
      profilePictureUrl: storedForeignPhoto,
    },
  ];
  const reserved = new Set<string>();
  const linkRows: Row[] = [];
  const pastRows: Row[] = [];
  const ownershipPeriods: Row[] = [];
  const links = collection(linkRows);
  const history = collection(pastRows);
  const animalRows = collection(animals);
  const ownerRows = collection([
    { id: 'owner', name: 'Tutor propio' },
    { id: 'third', name: 'Tutor de Pelos' },
    {
      id: 'other',
      name: 'Lorena Villa',
      email: 'lorena@example.invalid',
      cellPhone: 'private',
    },
  ]);
  const familyBranches: Array<
    Pick<FamilyBranch, 'root' | 'partner'> &
      Omit<Partial<FamilyBranch>, 'root' | 'partner'> & { _id?: string }
  > = [];
  const familyRows = collection(familyBranches);
  const otherCollections = new Map<string, Row[]>();
  const updateOne = (
    rows: Row[],
    filter: Row,
    update: { $set?: Row; $unset?: Row; $inc?: Record<string, number> },
  ) => {
    const row = rows.find((entry) => matches(entry, filter));
    if (!row) return Promise.resolve({ matchedCount: 0, modifiedCount: 0 });
    for (const [key, value] of Object.entries(update.$set ?? {})) {
      if (key.endsWith('.approvals'))
        (row[key.split('.')[0]] as Row).approvals = value;
      else row[key] = value;
    }
    for (const key of Object.keys(update.$unset ?? {})) delete row[key];
    for (const [key, step] of Object.entries(update.$inc ?? {}))
      row[key] = Number(row[key] ?? 0) + step;
    return Promise.resolve({ matchedCount: 1, modifiedCount: 1 });
  };
  const updateBranches = (
    filter: Row,
    update: {
      $set?: Partial<FamilyBranch>;
      $unset?: Record<string, string>;
      $inc: { revision: number };
      $addToSet?: { 'children.$.parentIds': string };
    },
  ) => {
    const matching = familyBranches.filter((branch) => matches(branch, filter));
    for (const branch of matching) {
      Object.assign(branch, update.$set);
      for (const key of Object.keys(update.$unset ?? {}))
        delete (branch as Row)[key];
      if (update.$addToSet) {
        const child = branch.children!.find(
          ({ id }) => id === filter['children.id'],
        )!;
        child.parentIds!.push(update.$addToSet['children.$.parentIds']);
      }
      branch.revision = (branch.revision ?? 0) + (update.$inc?.revision ?? 0);
    }
    return Promise.resolve({ modifiedCount: matching.length });
  };
  const branchList = jest.fn().mockResolvedValue([]);
  const manualList = jest.fn().mockResolvedValue([]);
  const session = { inTransaction: () => true } as ClientSession;
  const orderWrite = jest.fn().mockResolvedValue({ modifiedCount: 1 });
  const connection = {
    transaction: async (work: (session: ClientSession) => Promise<unknown>) => {
      const linksBefore = structuredClone(linkRows);
      const branchesBefore = structuredClone(familyBranches);
      const otherBefore = structuredClone(otherCollections);
      try {
        return await work(session);
      } catch (error) {
        linkRows.splice(0, linkRows.length, ...linksBefore);
        familyBranches.splice(0, familyBranches.length, ...branchesBefore);
        for (const [name, rows] of otherCollections) {
          rows.splice(0, rows.length, ...(otherBefore.get(name) ?? []));
        }
        throw error;
      }
    },
    db: {
      listCollections: () => ({
        toArray: () =>
          Promise.resolve(
            [
              'animal_genealogy_registered_links',
              ...otherCollections.keys(),
            ].map((name) => ({ name, type: 'collection' })),
          ),
      }),
      createCollection: (name: string) => {
        otherCollections.set(name, []);
        return Promise.resolve();
      },
      collection: (name: string) => {
        if (name === 'animals') return animalRows;
        if (name === 'users') return ownerRows;
        if (name === 'animal_genealogy_history')
          return {
            ...history,
            listIndexes: () => ({ toArray: () => Promise.resolve([]) }),
            createIndex: () => Promise.resolve('index'),
          };
        if (name === 'animal_ownership_periods')
          return collection(ownershipPeriods);
        if (name === 'animal_ownership_controls')
          return {
            ...collection(
              animals.map(({ id, ownerId }) => ({
                animalId: id,
                ownerId,
                ownershipVersion: 1,
              })),
            ),
            updateOne: ({ animalId }: { animalId: string }) =>
              Promise.resolve({
                matchedCount: Number(!reserved.has(animalId)),
                modifiedCount: Number(!reserved.has(animalId)),
              }),
            findOne: ({ animalId }: { animalId: string }) =>
              Promise.resolve(reserved.has(animalId) ? { animalId } : null),
          };
        if (name === FAMILY_BRANCH_COLLECTION)
          return {
            ...familyRows,
            updateOne: updateBranches,
            updateMany: updateBranches,
            listIndexes: () => ({ toArray: () => Promise.resolve([]) }),
            createIndex: () => Promise.resolve('index'),
          };
        if (name !== 'animal_genealogy_registered_links') {
          const rows = otherCollections.get(name) ?? [];
          return {
            ...collection(rows),
            ...(name === 'animal_genealogy_family_operations' && {
              insertOne: (row: Row) =>
                Promise.resolve(rows.push(structuredClone(row))),
            }),
            updateOne: (filter: Row, update: Parameters<typeof updateOne>[2]) =>
              updateOne(rows, filter, update),
            updateMany: async (
              filter: Row,
              update: Parameters<typeof updateOne>[2],
            ) => {
              const matching = rows.filter((row) => matches(row, filter));
              for (const row of matching) await updateOne([row], {}, update);
              return {
                matchedCount: matching.length,
                modifiedCount: matching.length,
              };
            },
            listIndexes: () => ({ toArray: () => Promise.resolve([]) }),
            createIndex: () => Promise.resolve('index'),
          };
        }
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
  const manual = new MongoManualRelatives(connection, store);
  const branches = new MongoFamilyBranches(connection, store, manual);
  const requests = new MongoGenealogyRequests(connection, store, branches);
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
  const photoStorage = {
    getFileKey: (url: string) => new URL(url).pathname.slice(1),
    signAnimalMediaDownload: jest
      .fn()
      .mockResolvedValue({ downloadUrl: signedPhoto, expiresIn: 300 }),
  };
  return {
    store,
    branches,
    manual,
    requests,
    writes,
    historyStore,
    session,
    connection,
    animals,
    reserved,
    orderWrite,
    lookup: animalRows.findOne,
    findAnimalRows: jest.spyOn(animalRows, 'find'),
    photoStorage,
    linkRows,
    familyBranches,
    noticeRows: () => otherCollections.get('notifications') ?? [],
    outboxRows: () => otherCollections.get('notification_outbox') ?? [],
    requestRows: () => otherCollections.get('animal_genealogy_requests') ?? [],
    ownershipPeriods,
    branchList,
    manualList,
    owned,
  };
}

describe('Registered genealogy with the application HTTP routes and simulated Mongo', () => {
  let app: INestApplication<Server>;
  let f: ReturnType<typeof fixture>;
  let restoreBranchList: () => void;
  beforeEach(async () => {
    f = fixture();
    const module = await Test.createTestingModule({
      controllers: [
        ConnectedGenealogyController,
        RegisteredGenealogyController,
        ManualGenealogyHistoryController,
        AnimalFamilyBranchesController,
        FamilyChildRequestsController,
        FamilyCompletionRequestsController,
        FamilyPartnerRequestsController,
        FirstParentRequestsController,
        GenealogyRequestsController,
      ],
      providers: [
        ConnectedGenealogy,
        { provide: ManualRelativeDetails, useValue: {} },
        RegisteredGenealogy,
        AnimalFamilyBranches,
        GenealogyRequests,
        { provide: ManualGenealogyHistoryReader, useValue: {} },
        { provide: REGISTERED_GENEALOGY, useValue: f.store },
        { provide: FAMILY_BRANCH_STORE, useValue: f.branches },
        { provide: GENEALOGY_REQUESTS, useValue: f.requests },
        { provide: MongoManualRelatives, useValue: f.manual },
        { provide: MANUAL_RELATIVE_STORE, useValue: { list: f.manualList } },
        { provide: MANUAL_GENEALOGY_HISTORY, useValue: f.historyStore },
        { provide: 'IStorageService', useValue: f.photoStorage },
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
    const branchList = jest
      .spyOn(f.branches, 'list')
      .mockImplementation(f.branchList);
    restoreBranchList = () => branchList.mockRestore();
  });
  afterEach(async () => {
    await app.close();
  });

  const get = (path: string, actor = 'owner') =>
    request(app.getHttpServer())
      .get(path)
      .set('Authorization', `Bearer ${actor}`);
  const connected = (root: string, relative: string) =>
    endpoint(root, `connected/${relative}`);

  describe('the same family from Zeus, Athena and Pelos', () => {
    const [zeus, athena, pelos] = [mother, child, grandchild];
    const branches = (id: string) => endpoint(id, 'family-branches');
    const requestsPath = '/animal-genealogy/requests';
    const registered = (animalId: string) => ({ type: 'REGISTERED', animalId });
    const post = (url: string, owner: string, key?: number) => {
      const call = request(app.getHttpServer())
        .post(url)
        .set('Authorization', `Bearer ${owner}`);
      return key === undefined ? call : call.set('Idempotency-Key', uuid(key));
    };
    const decide = (id: string, owner: string, decision = 'ACCEPT') =>
      post(`${requestsPath}/${id}/decision`, owner).send({ decision });
    const branchOf = (res: request.Response) => res.body as FamilyBranch;
    const requestIdOf = (res: request.Response) =>
      (res.body as { id: string }).id;
    const manualRequestId = (branch: FamilyBranch) =>
      branch.pendingPartner!.process!.children[0].requestId;
    let owners: string[];

    beforeEach(() => {
      restoreBranchList();
      owners = ['owner', 'owner', 'owner'];
      f.animals[0].name = 'Zeus';
      f.animals[0].sex = 'Macho';
      f.animals[1].name = 'Athena';
      f.animals[1].sex = 'Hembra';
      f.animals[2].name = 'Pelos';
    });

    it('preserves a branch when its proposed partner has a different species', async () => {
      const opened = branchOf(
        await post(branches(zeus), 'owner', 311)
          .send({ child: registered(pelos) })
          .expect(201),
      );
      f.animals[1].species = 'DOG';
      const complete = () =>
        post(`${branches(zeus)}/${opened.id}/partner`, 'owner', 312).send(
          registered(athena),
        );
      await complete()
        .expect(409)
        .expect(({ body }) => {
          expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_MISMATCH' });
        });
      expect(f.linkRows).toHaveLength(1);
      expect(f.requestRows()).toHaveLength(0);
      await get(branches(zeus))
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            items: [
              {
                id: opened.id,
                partner: null,
                children: [{ id: pelos, parentIds: [zeus] }],
              },
            ],
          });
        });
      f.animals[1].species = 'CAT';
      await complete().expect(201);
    });

    it.each([false, true])(
      'reads new grandchildren from the grandparent after a fresh GET (initial descendants: %s)',
      async (initialDescendant) => {
        f.animals[1].ownerId = 'other';
        f.animals[2].ownerId = 'other';
        const descendants = (status = 200) =>
          get(connected(zeus, athena))
            .query({ section: 'family-branches' })
            .expect('Cache-Control', 'private, no-store')
            .expect(status);
        const createFirstGrandchild = () =>
          post(branches(athena), 'other', 280)
            .send({ child: registered(pelos) })
            .expect(201);
        const existing = initialDescendant
          ? branchOf(await createFirstGrandchild())
          : null;
        const invitation = await post(
          endpoint(zeus, 'family-child-requests'),
          'owner',
          281,
        )
          .send({ child: registered(athena) })
          .expect(201);
        await descendants(404);
        await decide(requestIdOf(invitation), 'other').expect(200);

        const confirmedChildren = (response: request.Response) =>
          (response.body as { items: FamilyBranch[] }).items
            .flatMap(({ children }) => children)
            .filter(({ parentIds }) => parentIds?.includes(athena))
            .map(({ id }) => id);
        expect(confirmedChildren(await descendants())).toEqual(
          initialDescendant ? [pelos] : [],
        );
        const branch = existing ?? branchOf(await createFirstGrandchild());
        expect(confirmedChildren(await descendants())).toEqual([pelos]);

        await post(`${branches(athena)}/${branch.id}/children`, 'other', 282)
          .send(registered(foreign))
          .expect(201);
        expect(confirmedChildren(await descendants()).sort()).toEqual(
          [pelos, foreign].sort(),
        );
        await get(connected(zeus, foreign)).query({ via: athena }).expect(200);
      },
    );

    describe('a selected manual child in a shared branch', () => {
      const [rootId, candidateId] = [zeus, athena];
      const date = '2022-06-15';
      const manual = (name: string) => ({
        type: 'MANUAL',
        details: { name, birthDate: date },
      });
      const createBranch = (key = 341, name = 'Pelos') =>
        post(branches(rootId), 'owner', key).send({ child: manual(name) });
      const ask = (branchId: string, manualChildId: string, owner = 'owner') =>
        post(
          `${branches(rootId)}/${branchId}/partner-requests`,
          owner,
          343,
        ).send({ candidateAnimalId: candidateId, manualChildId });

      beforeEach(() => {
        f.animals[0].name = 'Athena';
        f.animals[1].name = 'Silvestre';
        f.animals[1].ownerId = 'other';
      });

      it('confirms both manual children together and preserves the branch on replay', async () => {
        const estimate = {
          unknownBirthDate: true,
          approximateAgeMinMonths: 0,
          approximateAgeMaxMonths: 6,
        };
        const first = branchOf(await createBranch().expect(201));
        const manualId = first.children[0].id;
        const url = `${branches(rootId)}/${first.id}`;
        const withSibling = branchOf(
          await post(`${url}/children`, 'owner', 342)
            .send({ type: 'MANUAL', details: { name: 'Luna', ...estimate } })
            .expect(201),
        );
        const siblingId = withSibling.children[1].id;
        const pending = await ask(first.id, manualId).expect(201);
        const requestId = requestIdOf(pending);
        expect(pending.body).toMatchObject({
          source: { animalId: rootId, name: 'Athena' },
          target: { animalId: candidateId, name: 'Silvestre' },
          status: 'PENDING',
          familyPartner: {
            familyBranchId: first.id,
            children: [
              { id: manualId, type: 'MANUAL', name: 'Pelos' },
              { id: siblingId, type: 'MANUAL', name: 'Luna' },
            ],
          },
        });
        await ask(first.id, manualId).expect(200, pending.body as object);
        await ask(first.id, siblingId).expect(409);
        await get(branches(rootId))
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({
              items: [
                {
                  id: first.id,
                  partner: null,
                  pendingPartner: { requestId },
                  children: [
                    { id: manualId, parentIds: [rootId] },
                    { id: siblingId, parentIds: [rootId] },
                  ],
                },
              ],
            });
          });
        expect(await f.manual.find(rootId, manualId)).not.toHaveProperty(
          'familyPartnerId',
        );
        const {
          familyPartner: { process },
        } = pending.body as {
          familyPartner: { process: { children: { requestId: string }[] } };
        };
        const [firstRequest, secondRequest] = process.children;
        await decide(requestId, 'owner').expect(403);
        await get(branches(candidateId), 'other')
          .expect(200)
          .expect(({ body }) => {
            expect((body as { items: FamilyBranch[] }).items[0]).toMatchObject({
              id: first.id,
              partner: null,
              pendingPartner: { process },
            });
          });
        await decide(firstRequest.requestId, 'other')
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({ status: 'PENDING' });
          });
        expect(await f.manual.find(rootId, manualId)).not.toHaveProperty(
          'familyPartnerId',
        );
        const accepted = await decide(secondRequest.requestId, 'other').expect(
          200,
        );
        expect(accepted.body).toMatchObject({ status: 'ACCEPTED' });
        expect(
          (accepted.body as { familyPartner: object }).familyPartner,
        ).not.toHaveProperty('childRequestIds');
        await decide(secondRequest.requestId, 'other').expect(
          200,
          accepted.body as object,
        );
        await ask(first.id, manualId).expect(200, pending.body as object);

        const { items } = (await get(branches(rootId)).expect(200)).body as {
          items: FamilyBranch[];
        };
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({
          id: first.id,
          partner: { id: candidateId },
          children: [
            {
              id: manualId,
              type: 'MANUAL',
              birthDate: date,
              parentIds: [rootId, candidateId],
            },
            { id: siblingId, parentIds: [rootId, candidateId], ...estimate },
          ],
        });
        await get(branches(candidateId), 'other').expect(200, { items });
        expect(await f.manual.find(rootId, manualId)).toMatchObject({
          _id: manualId,
          createdByUserId: 'owner',
          familyPartnerId: candidateId,
        });
        expect(await f.manual.find(rootId, siblingId)).toMatchObject({
          familyPartnerId: candidateId,
        });
        expect(f.linkRows).toEqual([]);
        for (const [id, other, owner] of [
          [rootId, candidateId, 'owner'],
          [candidateId, rootId, 'other'],
        ]) {
          await get(endpoint(id), owner)
            .expect(200)
            .expect(({ body }) => {
              expect(body).toMatchObject({
                items: [{ relationship: 'PARTNER', relativeAnimalId: other }],
              });
            });
        }
      });

      it('requires a manual child from the branch and the root tutor', async () => {
        const branch = branchOf(await createBranch().expect(201));
        const other = branchOf(await createBranch(342, 'Luna').expect(201));
        const id = branch.children[0].id;
        await ask(branch.id, other.children[0].id).expect(409);
        await ask(branch.id, id, 'other').expect(403);
        await post(
          `${branches(candidateId)}/${branch.id}/partner-requests`,
          'other',
          343,
        )
          .send({ candidateAnimalId: candidateId, manualChildId: id })
          .expect(400);
        const route = `${branches(rootId)}/${branch.id}/partner-requests`;
        await post(route, 'owner', 343)
          .send({
            candidateAnimalId: candidateId,
            manualChildId: id,
            childAnimalId: id,
          })
          .expect(400);
        await post(route, 'owner', 343)
          .send({
            candidateAnimalId: candidateId,
            manualChildId: id,
            inviteChildrenSeparately: true,
          })
          .expect(400);
      });

      it.each(['REJECT', 'CANCEL'])(
        'preserves the manual child and frees the slot on %s',
        async (outcome) => {
          const branch = branchOf(await createBranch().expect(201));
          const manualId = branch.children[0].id;
          const response = await ask(branch.id, manualId).expect(201);
          const id = requestIdOf(response);
          if (outcome === 'REJECT')
            await decide(id, 'other', 'REJECT').expect(200);
          else await post(`${requestsPath}/${id}/cancel`, 'owner').expect(200);
          await get(branches(rootId))
            .expect(200)
            .expect(({ body }) => {
              expect(body).toMatchObject({
                items: [
                  {
                    id: branch.id,
                    partner: null,
                    children: [{ id: manualId, parentIds: [rootId] }],
                  },
                ],
              });
              expect(
                (body as { items: FamilyBranch[] }).items[0],
              ).not.toHaveProperty('pendingPartner');
            });
          expect(await f.manual.find(rootId, manualId)).not.toHaveProperty(
            'familyPartnerId',
          );
        },
      );
    });

    async function readFamily(branchId: string) {
      const familyBranches: { items: FamilyBranch[] }[] = [];
      const registeredLinks: { items: RegisteredGenealogyLinkView[] }[] = [];
      for (const [index, id] of [zeus, athena, pelos].entries()) {
        const owner = owners[index];
        familyBranches.push(
          (await get(branches(id), owner).expect(200))
            .body as (typeof familyBranches)[number],
        );
        registeredLinks.push(
          (await get(endpoint(id), owner).expect(200))
            .body as (typeof registeredLinks)[number],
        );
      }
      const requests = (
        await get(requestsPath)
          .query({ direction: 'OUTGOING', familyBranchId: branchId })
          .expect(200)
      ).body as { items: { status: string }[] };
      return { familyBranches, registeredLinks, requests };
    }

    async function expectConfirmedFamily(branchId: string) {
      const snapshot = await readFamily(branchId);
      const { familyBranches, registeredLinks } = snapshot;
      const [branch] = familyBranches[0].items;
      expect(branch).toMatchObject({
        id: branchId,
        root: { id: zeus },
        partner: { id: athena },
        children: [{ id: pelos, parentIds: [zeus, athena] }],
      });
      expect(familyBranches).toEqual(
        Array.from({ length: 3 }, () => ({ items: [branch] })),
      );
      expect(f.familyBranches).toMatchObject([
        { id: branchId, children: [{ id: pelos, parentIds: [zeus, athena] }] },
      ]);
      expect(
        registeredLinks.map(({ items }) =>
          items.map(({ relativeAnimalId, relationship }) => [
            relativeAnimalId,
            relationship,
          ]),
        ),
      ).toEqual([
        expect.arrayContaining([
          [athena, 'PARTNER'],
          [pelos, 'CHILD'],
        ]) as unknown,
        expect.arrayContaining([
          [zeus, 'PARTNER'],
          [pelos, 'CHILD'],
        ]) as unknown,
        expect.arrayContaining([
          [zeus, 'FATHER'],
          [athena, 'MOTHER'],
        ]) as unknown,
      ]);
      expect(registeredLinks.map(({ items }) => items.length)).toEqual([
        2, 2, 2,
      ]);
      expect(
        registeredLinks[0].items.find(
          ({ relationship }) => relationship === 'PARTNER',
        )?.id,
      ).toEqual(
        registeredLinks[1].items.find(
          ({ relationship }) => relationship === 'PARTNER',
        )?.id,
      );
      for (const [root, owner, relative, index] of [
        [zeus, owners[0], athena, 1],
        [athena, owners[1], pelos, 2],
        [pelos, owners[2], zeus, 0],
      ] as const) {
        await get(connected(root, relative), owner)
          .query({ section: 'family-branches' })
          .expect(200)
          .expect(({ body }) => {
            const { id, root, partner, children, revision } = branch;
            expect(body).toMatchObject({
              readOnly: true,
              items: [{ id, root, partner, children, revision }],
            });
          });
        await get(connected(root, relative), owner)
          .query({ section: 'registered-links' })
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({ items: registeredLinks[index].items });
          });
      }
      return snapshot;
    }

    it.each([true, false])(
      'preserves one branch and the same links on direct writes and replays (child first: %s)',
      async (childFirst) => {
        const initialBody = childFirst ? { child: registered(pelos) } : {};
        const first = branchOf(
          await post(branches(zeus), 'owner', 301)
            .send(initialBody)
            .expect(201),
        );
        await post(branches(zeus), 'owner', 301)
          .send(initialBody)
          .expect(200, first);
        if (childFirst) expect(first.children[0].parentIds).toEqual([zeus]);
        const partnerPath = `${branches(zeus)}/${first.id}/partner`;
        const pair = branchOf(
          await post(partnerPath, 'owner', 302)
            .send(registered(athena))
            .expect(201),
        );
        await post(partnerPath, 'owner', 302)
          .send(registered(athena))
          .expect(200, pair);
        if (!childFirst) {
          const childPath = `${branches(zeus)}/${first.id}/children`;
          const added = branchOf(
            await post(childPath, 'owner', 303)
              .send(registered(pelos))
              .expect(201),
          );
          await post(childPath, 'owner', 303)
            .send(registered(pelos))
            .expect(200, added);
        }
        const confirmed = await expectConfirmedFamily(first.id);
        expect(confirmed.requests.items).toEqual([]);
      },
    );

    it.each(['ACCEPT', 'REJECT', 'CANCEL'])(
      'keeps the same branch across separate permissions and a final %s',
      async (outcome) => {
        owners = ['owner', 'other', 'third'];
        f.animals[1].ownerId = 'other';
        f.animals[2].ownerId = 'third';
        const childPath = endpoint(zeus, 'family-child-requests');
        const childBody = { child: registered(pelos) };
        const childRequest = await post(childPath, 'owner', 301)
          .send(childBody)
          .expect(201);
        const first = childRequest.body as {
          id: string;
          familyChild: { familyBranchId: string };
        };
        const branchId = first.familyChild.familyBranchId;
        await post(childPath, 'owner', 301).send(childBody).expect(200, first);
        await decide(first.id, 'third').expect(200);
        await decide(first.id, 'third').expect(200);

        const partnerPath = `${branches(zeus)}/${branchId}/partner-requests`;
        const partnerBody = {
          candidateAnimalId: athena,
          inviteChildrenSeparately: true,
        };
        const partnerRequest = await post(partnerPath, 'owner', 302)
          .send(partnerBody)
          .expect(201);
        await post(partnerPath, 'owner', 302)
          .send(partnerBody)
          .expect(200, partnerRequest.body as object);
        const before = await readFamily(branchId);
        expect(before.familyBranches[0].items[0]).toMatchObject({
          id: branchId,
          partner: null,
          pendingPartner: { candidate: { id: athena } },
          children: [{ id: pelos, parentIds: [zeus] }],
        });
        expect(before.familyBranches[1].items).toEqual([]);
        expect(before.registeredLinks[1].items).toEqual([]);

        const accepted = await decide(
          requestIdOf(partnerRequest),
          'other',
        ).expect(200);
        const {
          familyPartner: {
            childRequestIds: [linkRequestId],
          },
        } = accepted.body as {
          familyPartner: { childRequestIds: string[] };
        };
        await decide(requestIdOf(partnerRequest), 'other').expect(200);
        await decide(linkRequestId, 'other')
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({ status: 'PENDING' });
          });
        await decide(linkRequestId, 'other').expect(200);
        const pending = await readFamily(branchId);
        expect(pending.familyBranches[1].items[0]).toMatchObject({
          id: branchId,
          partner: { id: athena },
          children: [{ id: pelos, parentIds: [zeus] }],
        });
        expect(
          pending.registeredLinks[1].items.map(
            ({ relationship }) => relationship,
          ),
        ).toEqual(['PARTNER']);
        expect(
          pending.registeredLinks[2].items.map(
            ({ relationship }) => relationship,
          ),
        ).toEqual(['FATHER']);
        expect(
          pending.requests.items.map(({ status }) => status).sort(),
        ).toEqual(['ACCEPTED', 'ACCEPTED', 'PENDING']);
        await get(connected(athena, pelos), 'other').expect(404);

        if (outcome === 'ACCEPT') {
          await decide(linkRequestId, 'third').expect(200);
          await decide(linkRequestId, 'third').expect(200);
          const after = await expectConfirmedFamily(branchId);
          expect(after.requests.items.map(({ status }) => status)).toEqual([
            'ACCEPTED',
            'ACCEPTED',
            'ACCEPTED',
          ]);
        } else {
          if (outcome === 'CANCEL')
            await post(
              `${requestsPath}/${linkRequestId}/cancel`,
              'owner',
            ).expect(200);
          else await decide(linkRequestId, 'third', 'REJECT').expect(200);
          const after = await readFamily(branchId);
          expect(after.familyBranches).toEqual(pending.familyBranches);
          expect(after.registeredLinks).toEqual(pending.registeredLinks);
          expect(
            after.requests.items.map(({ status }) => status).sort(),
          ).toEqual([
            'ACCEPTED',
            'ACCEPTED',
            outcome === 'CANCEL' ? 'CANCELLED' : 'REJECTED',
          ]);
        }
      },
    );

    async function linkFirstChild(previousConsent = true) {
      owners = ['owner', 'other', previousConsent ? 'third' : 'owner'];
      f.animals[0].name = 'Silvestre';
      f.animals[1].ownerId = 'other';
      f.animals[2].ownerId = owners[2];
      if (!previousConsent) {
        const branch = await post(branches(zeus), 'owner', 311)
          .send({ child: registered(pelos) })
          .expect(201);
        f.animals[2].ownerId = 'third';
        owners[2] = 'third';
        return branchOf(branch).id;
      }
      const response = await post(
        endpoint(zeus, 'family-child-requests'),
        'owner',
        311,
      )
        .send({ child: registered(pelos) })
        .expect(201);
      const first = response.body as {
        id: string;
        familyChild: { familyBranchId: string };
      };
      const initial = await readFamily(first.familyChild.familyBranchId);
      expect(initial.familyBranches[0].items[0]).toMatchObject({
        partner: null,
        children: [],
      });
      expect(initial.registeredLinks[2].items).toEqual([]);
      await decide(first.id, 'third').expect(200);
      return first.familyChild.familyBranchId;
    }

    const selectPartner = (
      initiatorId: string,
      owner: string,
      branchId: string,
    ) =>
      post(
        `${branches(initiatorId)}/${branchId}/partner-requests`,
        owner,
        312,
      ).send({ candidateAnimalId: athena, childAnimalId: pelos });

    const selectFamilyByAnimals = (
      initiatorId: string,
      owner: string,
      rootAnimalId = zeus,
    ) =>
      post(
        endpoint(initiatorId, 'family-completion-requests'),
        owner,
        312,
      ).send({ rootAnimalId, candidateAnimalId: athena, childAnimalId: pelos });

    function requestFirstParent(
      key = 313,
      parentAnimalId = zeus,
      owner = 'third',
    ) {
      return post(endpoint(pelos, 'first-parent-requests'), owner, key).send({
        parentAnimalId,
      });
    }

    function useThreeOwners() {
      owners = ['owner', 'other', 'third'];
      f.animals[0].name = 'Silvestre';
      f.animals[1].ownerId = 'other';
      f.animals[2].ownerId = 'third';
    }

    describe('removes family links and sends one notice per affected tutor', () => {
      function unlink(
        animalId: string,
        owner: string,
        branchId: string,
        memberId: string,
        relationship: string,
      ) {
        return request(app.getHttpServer())
          .delete(`${branches(animalId)}/${branchId}/members/${memberId}`)
          .set('Authorization', `Bearer ${owner}`)
          .set('Idempotency-Key', uuid(361))
          .query({ relationship });
      }

      function notices(
        branchId: string,
        expected: [string, string][],
        actorName: string,
      ) {
        const items = f
          .noticeRows()
          .filter(({ type }) => type === 'ANIMAL_GENEALOGY_LINK_REMOVED');
        expect(
          items.map(({ userId, animalId }) => [userId, animalId]).sort(),
        ).toEqual(expected.sort());
        for (const item of items)
          expect(item).toMatchObject({
            genealogyRemoval: { familyBranchId: branchId, actorName },
          });
      }

      async function registeredFamily() {
        const branchId = await linkFirstChild();
        const pair = await selectPartner(zeus, 'owner', branchId).expect(201);
        await decide(requestIdOf(pair), 'other').expect(200);
        return branchId;
      }

      function manualChild(name: string) {
        return { type: 'MANUAL', details: { name } };
      }

      async function familyWithSiblings(partner: object) {
        f.animals[3].ownerId = 'owner';
        const { id } = branchOf(
          await post(branches(zeus), 'owner', 380)
            .send({ child: registered(pelos) })
            .expect(201),
        );
        const url = `${branches(zeus)}/${id}`;
        await post(`${url}/children`, 'owner', 381)
          .send(registered(foreign))
          .expect(201);
        await post(`${url}/children`, 'owner', 382)
          .send(manualChild('Max'))
          .expect(201);
        return branchOf(
          await post(`${url}/partner`, 'owner', 383).send(partner).expect(201),
        );
      }

      it.each([
        [zeus, athena],
        [athena, zeus],
      ])(
        'removes registered parent %s for all common children and keeps unrelated links',
        async (removed, retained) => {
          const branch = await familyWithSiblings(registered(athena));
          const actingChild = pelos;
          const independent = branchOf(
            await post(branches(removed), 'owner', 384)
              .send({ child: manualChild('Otra familia') })
              .expect(201),
          );
          const nonCommon = branchOf(
            await post(`${branches(zeus)}/${branch.id}/children`, 'owner', 385)
              .send(manualChild('Filiación parcial'))
              .expect(201),
          ).children.at(-1)!;
          // Model a sibling whose second parent was never approved.
          f.familyBranches
            .find(({ id }) => id === branch.id)!
            .children!.find(({ id }) => id === nonCommon.id)!.parentIds = [
            retained,
          ];
          await f.manual.setFamilyParents(
            (await f.manual.find(zeus, nonCommon.id))!,
            [retained],
            f.session,
          );
          const manualSibling = branch.children.find(
            ({ type }) => type === 'MANUAL',
          )!;
          useThreeOwners();
          f.animals[3].ownerId = 'sibling-tutor';
          const retainedActor = retained === zeus ? 'owner' : 'other';
          const removedActor = removed === zeus ? 'owner' : 'other';
          const unrelatedLink = registeredLink(
            { id: removed, sex: 'Hembra' },
            { id: foreign, sex: 'Macho' },
            'SIBLING',
            at,
          );
          f.linkRows.push(unrelatedLink);
          await unlink(
            actingChild,
            'third',
            branch.id,
            removed,
            'PARENT',
          ).expect(204);
          await unlink(
            actingChild,
            'third',
            branch.id,
            removed,
            'PARENT',
          ).expect(204);

          const expected = {
            id: branch.id,
            root: { id: retained },
            partner: null,
            children: [
              ...branch.children.map(({ id }) => ({
                id,
                parentIds: [retained],
              })),
              { id: nonCommon.id, parentIds: [retained] },
            ],
          };
          for (const [id, actor] of [
            [retained, retainedActor],
            [pelos, 'third'],
            [foreign, 'sibling-tutor'],
          ])
            await get(branches(id), actor)
              .expect(200)
              .expect(({ body }) =>
                expect(body).toMatchObject({ items: [expected] }),
              );
          await get(branches(removed), removedActor)
            .expect(200)
            .expect(({ body }) => {
              expect(body).toMatchObject({ items: [independent] });
            });
          await get(connected(retained, foreign), retainedActor)
            .query({ section: 'family-branches' })
            .expect(200)
            .expect(({ body }) =>
              expect(body).toMatchObject({ items: [expected] }),
            );
          await get(connected(removed, pelos), removedActor).expect(404);
          await get(endpoint(pelos), 'third')
            .expect(200)
            .expect(({ body }) =>
              expect(body).toMatchObject({
                items: [{ relativeAnimalId: retained }],
              }),
            );
          await get(endpoint(foreign), 'sibling-tutor')
            .expect(200)
            .expect(({ body }) => {
              const { items } = body as {
                items: { relativeAnimalId: string; relationship: string }[];
              };
              expect(
                items.map(({ relativeAnimalId }) => relativeAnimalId).sort(),
              ).toEqual([removed, retained].sort());
              expect(
                items.find(
                  ({ relativeAnimalId }) => relativeAnimalId === removed,
                )?.relationship,
              ).toBe('SIBLING');
            });
          expect(f.linkRows).toContainEqual(unrelatedLink);
          expect(await f.manual.find(zeus, manualSibling.id)).toMatchObject({
            anchorId: retained,
          });
          expect(
            await f.manual.find(zeus, manualSibling.id),
          ).not.toHaveProperty('familyPartnerId');
          notices(
            branch.id,
            [
              ['owner', zeus],
              ['other', athena],
              ['third', pelos],
              ['sibling-tutor', foreign],
            ],
            'Tutor de Pelos',
          );
        },
      );

      it.each([false, true])(
        'keeps all siblings and manual records when removing a parent (retain manual: %s)',
        async (retainManual) => {
          const branch = await familyWithSiblings(manualChild('Athena manual'));
          const manualId = branch.partner!.id;
          const removed = retainManual ? zeus : manualId;
          const retained = retainManual ? manualId : zeus;
          useThreeOwners();
          f.animals[3].ownerId = 'sibling-tutor';
          // A sibling transfer reservation must roll back the whole removal.
          f.reserved.add(foreign);
          await unlink(pelos, 'third', branch.id, removed, 'PARENT').expect(
            409,
          );
          await get(branches(pelos), 'third')
            .expect(200)
            .expect(({ body }) =>
              expect(body).toMatchObject({ items: [branch] }),
            );
          notices(branch.id, [], 'Tutor de Pelos');
          f.reserved.delete(foreign);

          await unlink(pelos, 'third', branch.id, removed, 'PARENT').expect(
            204,
          );
          const expected = {
            id: branch.id,
            root: {
              id: retained,
              ...(retainManual && { type: 'MANUAL', treeAnimalId: zeus }),
            },
            partner: null,
            children: branch.children.map(({ id }) => ({
              id,
              parentIds: [retained],
            })),
          };
          for (const [id, actor] of [
            [pelos, 'third'],
            [foreign, 'sibling-tutor'],
          ])
            await get(branches(id), actor)
              .expect(200)
              .expect(({ body }) =>
                expect(body).toMatchObject({ items: [expected] }),
              );
          if (retainManual) {
            await get(branches(zeus), 'owner').expect(200, { items: [] });
            await get(endpoint(pelos), 'third').expect(200, {
              animalId: pelos,
              items: [],
            });
          }
          expect(await f.manual.find(zeus, manualId)).toMatchObject({
            _id: manualId,
            detachedPartner: true,
          });
          expect(
            (await f.manual.list(zeus, 10)).map(({ _id }) => _id),
          ).not.toContain(manualId);
          notices(
            branch.id,
            [
              ['owner', zeus],
              ['third', pelos],
              ['sibling-tutor', foreign],
            ],
            'Tutor de Pelos',
          );
        },
      );

      it.each([
        [athena, zeus],
        [zeus, athena],
      ])(
        'replaces registered parent %s with a manual parent from the child tree',
        async (removed, retained) => {
          const branchId = await registeredFamily();
          await unlink(pelos, 'third', branchId, removed, 'PARENT').expect(204);
          const path = `${branches(pelos)}/${branchId}/partner`;
          const body = {
            type: 'MANUAL',
            childAnimalId: pelos,
            details: { name: 'Nuevo progenitor' },
          };
          const pending = branchOf(
            await post(path, 'third', 369).send(body).expect(201),
          );
          await decide(
            manualRequestId(pending),
            retained === zeus ? 'owner' : 'other',
          ).expect(200);
          const completed = (await readFamily(branchId)).familyBranches[2]
            .items[0];
          const manualId = completed.partner!.id;
          expect(completed).toMatchObject({
            id: branchId,
            root: { id: retained },
            partner: { id: manualId, type: 'MANUAL', treeAnimalId: pelos },
            children: [{ id: pelos, parentIds: [retained, manualId] }],
          });
          await post(path, 'third', 369).send(body).expect(200, pending);
          const after = await readFamily(branchId);
          const retainedIndex = retained === zeus ? 0 : 1;
          expect(after.familyBranches[2].items).toEqual([completed]);
          expect(after.familyBranches[retainedIndex].items).toEqual([
            completed,
          ]);
          expect(after.familyBranches[1 - retainedIndex].items).toEqual([]);
          expect(
            after.registeredLinks[2].items.map(
              ({ relativeAnimalId }) => relativeAnimalId,
            ),
          ).toEqual([retained]);
          expect(await f.manual.list(pelos, 10)).toHaveLength(1);
        },
      );

      it.each(['OWNER_CHANGED', 'EDGE_CHANGED'])(
        'requires current approval for a manual replacement after %s',
        async (change) => {
          const branchId = await registeredFamily();
          await unlink(pelos, 'third', branchId, zeus, 'PARENT').expect(204);
          if (change === 'OWNER_CHANGED') {
            f.animals[1].ownerId = 'new-tutor';
            owners[1] = 'new-tutor';
          } else {
            f.linkRows.find(
              ({ kind, leftId, rightId }) =>
                kind === 'PARENT' && leftId === athena && rightId === pelos,
            )!.createdAt = '2026-01-01T00:00:00.000Z';
          }
          const pending = branchOf(
            await post(`${branches(pelos)}/${branchId}/partner`, 'third', 369)
              .send({
                type: 'MANUAL',
                childAnimalId: pelos,
                details: { name: 'Nuevo progenitor' },
              })
              .expect(201),
          );
          const after = await readFamily(branchId);
          expect(after.familyBranches[2].items).toMatchObject([
            {
              id: branchId,
              root: { id: athena },
              partner: null,
              children: [{ id: pelos, parentIds: [athena] }],
            },
          ]);
          expect(await f.manual.list(pelos, 10)).toEqual([]);
          await decide(manualRequestId(pending), 'stranger').expect(404);
          await decide(manualRequestId(pending), owners[1]).expect(200);
          expect(
            (await readFamily(branchId)).familyBranches[2].items[0].partner,
          ).toMatchObject({ type: 'MANUAL' });
        },
      );

      it('reuses an individually accepted parentage link that was associated with the branch', async () => {
        useThreeOwners();
        const initial = await post(requestsPath, 'third', 368)
          .send({
            animalId: pelos,
            relativeAnimalId: zeus,
            relationship: 'PARENT',
          })
          .expect(201);
        await decide(requestIdOf(initial), 'owner').expect(200);
        const associated = await post(
          endpoint(zeus, 'family-child-requests'),
          'owner',
          369,
        )
          .send({ child: registered(pelos), associateConfirmed: true })
          .expect(201);
        const { familyBranchId } = (
          associated.body as { familyChild: { familyBranchId: string } }
        ).familyChild;
        const pair = await selectPartner(zeus, 'owner', familyBranchId).expect(
          201,
        );
        await decide(requestIdOf(pair), 'third').expect(200);
        await decide(requestIdOf(pair), 'other').expect(200);
        await unlink(pelos, 'third', familyBranchId, athena, 'PARENT').expect(
          204,
        );
        const pending = branchOf(
          await post(
            `${branches(pelos)}/${familyBranchId}/partner`,
            'third',
            370,
          )
            .send({
              type: 'MANUAL',
              childAnimalId: pelos,
              details: { name: 'Nuevo progenitor' },
            })
            .expect(201),
        );
        await decide(manualRequestId(pending), 'owner').expect(200);
        expect(
          (await readFamily(familyBranchId)).familyBranches[2].items[0],
        ).toMatchObject({
          id: familyBranchId,
          root: { id: zeus },
          partner: { type: 'MANUAL' },
        });
      });

      it.each([
        ['PARTNER', zeus, 'owner', athena, zeus, 'Tutor propio'],
        ['PARENT', pelos, 'third', athena, zeus, 'Tutor de Pelos'],
        ['PARENT', pelos, 'third', zeus, athena, 'Tutor de Pelos'],
        ['CHILD', athena, 'other', pelos, zeus, 'Lorena Villa'],
      ])(
        'removes a registered %s from the family and preserves the other links',
        async (
          relationship,
          initiator,
          actor,
          member,
          retainedParent,
          actorName,
        ) => {
          const branchId = await registeredFamily();
          await unlink(
            initiator,
            'stranger',
            branchId,
            member,
            relationship,
          ).expect(403);
          const deleted = await unlink(
            initiator,
            actor,
            branchId,
            member,
            relationship,
          );
          expect({
            status: deleted.status,
            body: deleted.body as unknown,
          }).toEqual({ status: 204, body: {} });
          await unlink(initiator, actor, branchId, member, relationship).expect(
            204,
          );
          const after = await readFamily(branchId);
          const retainedIndex = retainedParent === zeus ? 0 : 1;
          if (relationship === 'CHILD') {
            expect(after.familyBranches[0].items[0]).toMatchObject({
              id: branchId,
              partner: { id: athena },
              children: [],
            });
            expect(after.familyBranches[1]).toEqual(after.familyBranches[0]);
            expect(after.familyBranches[2].items).toEqual([]);
            expect(after.registeredLinks[2].items).toEqual([]);
            expect(
              after.registeredLinks[0].items.map(
                ({ relationship }) => relationship,
              ),
            ).toEqual(['PARTNER']);
          } else {
            expect(after.familyBranches[retainedIndex].items[0]).toMatchObject({
              id: branchId,
              root: { id: retainedParent },
              partner: null,
              children: [{ id: pelos, parentIds: [retainedParent] }],
            });
            expect(after.familyBranches[2]).toEqual(
              after.familyBranches[retainedIndex],
            );
            expect(after.familyBranches[1 - retainedIndex].items).toEqual([]);
            expect(
              after.registeredLinks[2].items.map(
                ({ relativeAnimalId }) => relativeAnimalId,
              ),
            ).toEqual([retainedParent]);
            expect(after.registeredLinks[1 - retainedIndex].items).toEqual([]);
          }
          expect(f.animals.map(({ id }) => id)).toEqual([
            zeus,
            athena,
            pelos,
            foreign,
          ]);
          notices(
            branchId,
            [
              ['owner', zeus],
              ['other', athena],
              ['third', pelos],
            ],
            actorName,
          );
        },
      );

      it.each([
        ['PARTNER', zeus, 'owner', 'Tutor propio'],
        ['PARENT', pelos, 'third', 'Tutor de Pelos'],
      ])(
        'removes a manual %s and retains the registered parent and child',
        async (relationship, initiator, actor, actorName) => {
          const branchId = await linkFirstChild();
          const pending = branchOf(
            await post(`${branches(zeus)}/${branchId}/partner`, 'owner', 362)
              .send({
                type: 'MANUAL',
                childAnimalId: pelos,
                details: { name: 'Athena' },
              })
              .expect(201),
          );
          await decide(manualRequestId(pending), 'third').expect(200);
          const manualId = pending.pendingPartner!.candidate.id;
          await unlink(
            initiator,
            actor,
            branchId,
            manualId,
            relationship,
          ).expect(204);
          await unlink(
            initiator,
            actor,
            branchId,
            manualId,
            relationship,
          ).expect(204);
          const after = await readFamily(branchId);
          expect(after.familyBranches[0].items[0]).toMatchObject({
            id: branchId,
            partner: null,
            children: [{ id: pelos, parentIds: [zeus] }],
          });
          expect(after.familyBranches[2]).toEqual(after.familyBranches[0]);
          if (relationship === 'PARTNER')
            expect(await f.manual.find(zeus, manualId)).toBeNull();
          else
            expect(await f.manual.find(zeus, manualId)).toMatchObject({
              detachedPartner: true,
            });
          expect(
            after.registeredLinks[2].items.map(
              ({ relativeAnimalId }) => relativeAnimalId,
            ),
          ).toEqual([zeus]);
          notices(
            branchId,
            [
              ['owner', zeus],
              ['third', pelos],
            ],
            actorName,
          );
        },
      );

      it('removes a manual child from both parents while preserving the pair', async () => {
        useThreeOwners();
        const branch = branchOf(
          await post(branches(zeus), 'owner', 362)
            .send({ child: { type: 'MANUAL', details: { name: 'Pelos' } } })
            .expect(201),
        );
        const manualId = branch.children[0].id;
        const pair = await post(
          `${branches(zeus)}/${branch.id}/partner-requests`,
          'owner',
          363,
        )
          .send({ candidateAnimalId: athena, manualChildId: manualId })
          .expect(201);
        await decide(requestIdOf(pair), 'other').expect(200);
        await unlink(zeus, 'owner', branch.id, manualId, 'CHILD').expect(204);
        const after = await readFamily(branch.id);
        expect(after.familyBranches[0].items[0]).toMatchObject({
          id: branch.id,
          partner: { id: athena },
          children: [],
        });
        expect(after.familyBranches[1]).toEqual(after.familyBranches[0]);
        expect(await f.manual.find(zeus, manualId)).toBeNull();
        notices(
          branch.id,
          [
            ['owner', zeus],
            ['other', athena],
          ],
          'Tutor propio',
        );
      });

      it('deduplicates affected animals of the same tutor', async () => {
        const branch = branchOf(
          await post(branches(zeus), 'owner', 362)
            .send({ child: registered(pelos) })
            .expect(201),
        );
        await post(`${branches(zeus)}/${branch.id}/partner`, 'owner', 363)
          .send(registered(athena))
          .expect(201);
        await unlink(zeus, 'owner', branch.id, athena, 'PARTNER').expect(204);
        notices(branch.id, [['owner', zeus]], 'Tutor propio');
      });

      it('keeps the same registered pair where it remains confirmed in another branch', async () => {
        const first = branchOf(
          await post(branches(zeus), 'owner', 364)
            .send({ child: registered(pelos) })
            .expect(201),
        );
        const second = branchOf(
          await post(branches(zeus), 'owner', 365).send({}).expect(201),
        );
        for (const [index, branch] of [first, second].entries())
          await post(
            `${branches(zeus)}/${branch.id}/partner`,
            'owner',
            366 + index,
          )
            .send(registered(athena))
            .expect(201);
        const pair = registeredLink(
          { id: zeus, sex: '' },
          { id: athena, sex: '' },
          'PARTNER',
          at,
        );
        f.linkRows.push(pair);
        await unlink(zeus, 'owner', first.id, athena, 'PARTNER').expect(204);
        expect(f.linkRows).toContainEqual(pair);
        await get(branches(athena), 'owner')
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({
              items: [{ id: second.id, partner: { id: athena } }],
            });
          });
      });
    });

    describe('creating a manual second parent from the registered family', () => {
      const manualAthena = {
        type: 'MANUAL',
        details: { name: 'Athena', sex: 'FEMALE', birthDate: '2022-05-06' },
        childAnimalId: pelos,
      };
      const complete = (animalId: string, owner: string, branchId: string) =>
        post(`${branches(animalId)}/${branchId}/partner`, owner, 351).send(
          manualAthena,
        );

      it.each([
        [2, 0, false],
        [5, 0, true],
        [5, 4, true],
      ] as const)(
        'completes all %i siblings from child %i (external tutors: %s)',
        async (count, initiatorIndex, externalTutors) => {
          const siblings = [
            pelos,
            ...Array.from({ length: count - 1 }, (_, i) => uuid(500 + i)),
          ];
          for (const [index, id] of siblings.entries()) {
            if (id === pelos) continue;
            f.animals.push({
              id,
              ownerId: 'owner',
              name: `Cría ${index}`,
              code: `AR-M${index}`,
              species: 'CAT',
              sex: 'Macho',
            });
          }
          const opened = branchOf(
            await post(branches(zeus), 'owner', 510)
              .send({ child: registered(pelos) })
              .expect(201),
          );
          const path = `${branches(zeus)}/${opened.id}`;
          for (const [index, id] of siblings.slice(1).entries())
            await post(`${path}/children`, 'owner', 511 + index)
              .send(registered(id))
              .expect(201);
          const manualChild = branchOf(
            await post(`${path}/children`, 'owner', 520)
              .send({ type: 'MANUAL', details: { name: 'Hermana manual' } })
              .expect(201),
          ).children.at(-1)!;
          const childTutors = siblings.map((_, i) =>
            externalTutors ? (i === 0 || i === 4 ? 'third' : 'other') : 'owner',
          );
          for (const [index, id] of siblings.entries())
            f.animals.find((animal) => animal.id === id)!.ownerId =
              childTutors[index];
          const initiatingAnimal = siblings[initiatorIndex];
          const actor = childTutors[initiatorIndex];
          const save = () =>
            post(
              `${branches(initiatingAnimal)}/${opened.id}/partner`,
              actor,
              530,
            ).send({ ...manualAthena, childAnimalId: initiatingAnimal });
          const created = branchOf(await save().expect(201));
          const manualId = (
            created.partner ?? created.pendingPartner!.candidate
          ).id;
          const childIds = [...siblings, manualChild.id];
          if (externalTutors) {
            const process = created.pendingPartner!.process!;
            expect(process.children.map(({ childId }) => childId)).toEqual(
              childIds,
            );
            expect(created.partner).toBeNull();
            expect(await f.manual.find(initiatingAnimal, manualId)).toBeNull();
            const notices = f
              .noticeRows()
              .filter(
                ({ type }) => type === 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
              );
            expect(
              notices.filter(({ userId }) => userId === 'other'),
            ).toHaveLength(3);
            expect(
              notices.filter(({ userId }) => userId === 'owner'),
            ).toHaveLength(childIds.length);
            const preview = (
              await get(
                `${requestsPath}/${process.children[1].requestId}`,
                'other',
              ).expect(200)
            ).body as unknown;
            expect(preview).toMatchObject({
              target: { animalId: manualId },
              familyPartner: {
                candidate: { type: 'MANUAL' },
                processId: process.id,
              },
            });
            for (const [index, { requestId }] of process.children.entries()) {
              await decide(requestId, 'owner').expect(200);
              if (childTutors[index] === 'other')
                await decide(requestId, 'other').expect(200);
              if (index < process.children.length - 1) {
                expect(
                  await f.manual.find(initiatingAnimal, manualId),
                ).toBeNull();
                await get(branches(initiatingAnimal), actor)
                  .expect(200)
                  .expect(({ body }) =>
                    expect(body).toMatchObject({
                      items: [
                        {
                          partner: null,
                          children: childIds.map((id) => ({
                            id,
                            parentIds: [zeus],
                          })),
                        },
                      ],
                    }),
                  );
              }
            }
            await get(`${requestsPath}/${process.id}`, actor)
              .expect(200)
              .expect(({ body }) =>
                expect(body).toMatchObject({ status: 'ACCEPTED' }),
              );
          }
          await save().expect(200, created);
          const confirmed = {
            id: opened.id,
            partner: { id: manualId, type: 'MANUAL' },
            children: childIds.map((id) => ({
              id,
              parentIds: [zeus, manualId],
            })),
          };
          for (const [id, tutor] of [
            [zeus, 'owner'],
            ...siblings.map((id, index) => [id, childTutors[index]]),
          ])
            await get(branches(id), tutor)
              .expect(200)
              .expect(({ body }) =>
                expect(body).toMatchObject({ items: [confirmed] }),
              );
          expect(await f.manual.list(initiatingAnimal, 10)).toMatchObject([
            { _id: manualId, name: 'Athena' },
          ]);
          expect(await f.manual.find(zeus, manualChild.id)).toMatchObject({
            familyPartnerId: manualId,
          });
          const finalNotices = f
            .noticeRows()
            .filter(({ type }) => type === 'ANIMAL_GENEALOGY_LINK_ADDED');
          expect(finalNotices.map(({ userId }) => userId).sort()).toEqual(
            externalTutors ? ['other', 'owner', 'third'] : ['owner'],
          );
          for (const notice of finalNotices)
            expect(notice).toMatchObject({
              genealogyAddition: {
                familyBranchId: opened.id,
                actorName: externalTutors ? 'Tutor de Pelos' : 'Tutor propio',
              },
            });
        },
      );

      it.each(['REJECT', 'CANCEL', 'EXPIRE', 'OWNER_CHANGED'] as const)(
        'keeps the original family when the manual proposal ends with %s',
        async (action) => {
          const branchId = await linkFirstChild();
          const pending = branchOf(
            await complete(pelos, 'third', branchId).expect(201),
          );
          const { requestId, candidate } = pending.pendingPartner!;
          if (action === 'REJECT')
            await decide(manualRequestId(pending), 'owner', 'REJECT').expect(
              200,
            );
          else if (action === 'CANCEL')
            await post(`${requestsPath}/${requestId}/cancel`, 'third').expect(
              200,
            );
          else if (action === 'EXPIRE') {
            f.requestRows().find(({ _id }) => _id === requestId)!.expiresAt =
              '2000-01-01T00:00:00.000Z';
            await f.requests.expireBatch(20);
          } else {
            await f.requests.closeForOwnershipChange(
              pelos,
              new Date().toISOString(),
              f.session,
              f.connection,
            );
            f.animals[2].ownerId = 'new-tutor';
            owners[2] = 'new-tutor';
          }
          const read = (await readFamily(branchId)).familyBranches[2].items[0];
          expect(read).toMatchObject({
            id: branchId,
            partner: null,
            children: [{ id: pelos, parentIds: [zeus] }],
          });
          expect(read.pendingPartner).toBeUndefined();
          expect(await f.manual.find(pelos, candidate.id)).toBeNull();
          expect(
            f
              .noticeRows()
              .some(({ type }) => type === 'ANIMAL_GENEALOGY_LINK_ADDED'),
          ).toBe(false);
        },
      );

      it.each([false, true])(
        'confirms a manual parent after consent from the other tutor (started by child: %s)',
        async (fromChild) => {
          let branchId: string;
          if (fromChild) {
            useThreeOwners();
            const first = await requestFirstParent().expect(201);
            branchId = (
              first.body as { familyChild: { familyBranchId: string } }
            ).familyChild.familyBranchId;
            await decide(requestIdOf(first), 'owner').expect(200);
          } else branchId = await linkFirstChild();
          const initiator = fromChild ? pelos : zeus;
          const actor = fromChild ? 'third' : 'owner';
          const before = await readFamily(branchId);
          const firstLinks = before.registeredLinks;
          await complete(initiator, 'stranger', branchId).expect(403);
          const pending = branchOf(
            await complete(initiator, actor, branchId).expect(201),
          );
          expect(pending.partner).toBeNull();
          expect(await f.manual.list(initiator, 10)).toEqual([]);
          await decide(
            manualRequestId(pending),
            fromChild ? 'owner' : 'third',
          ).expect(200);
          const completed = (await readFamily(branchId)).familyBranches[2]
            .items[0];
          const manualId = completed.partner!.id;
          expect(completed).toMatchObject({
            id: branchId,
            root: { id: zeus },
            partner: {
              id: manualId,
              type: 'MANUAL',
              name: 'Athena',
              birthDate: '2022-05-06',
              ...(fromChild && { treeAnimalId: pelos }),
            },
            children: [{ id: pelos, parentIds: [zeus, manualId] }],
          });
          await complete(initiator, actor, branchId).expect(200, pending);
          const after = await readFamily(branchId);
          expect(after.familyBranches[0].items).toEqual([completed]);
          expect(after.familyBranches[2].items).toEqual([completed]);
          expect(after.familyBranches[1].items).toEqual([]);
          expect(after.registeredLinks).toEqual(firstLinks);
          expect(f.familyBranches).toHaveLength(1);
          expect(await f.manual.find(initiator, manualId)).toMatchObject({
            _id: manualId,
            anchorId: zeus,
            relationship: 'PARTNER',
            createdByUserId: actor,
          });
          const otherPerspective = fromChild ? zeus : pelos;
          expect(await f.manual.find(otherPerspective, manualId)).toBeNull();
          await get(requestsPath, actor)
            .query({ direction: 'OUTGOING', familyBranchId: branchId })
            .expect(200)
            .expect(({ body }) => {
              expect(body).toMatchObject({
                items: [{ status: 'ACCEPTED' }, { status: 'ACCEPTED' }],
              });
            });
        },
      );

      it('asks the current child tutor rather than reusing the previous tutor’s acceptance', async () => {
        const branchId = await linkFirstChild();
        f.animals[2].ownerId = 'new-tutor';
        owners[2] = 'new-tutor';
        const pending = branchOf(
          await complete(zeus, 'owner', branchId).expect(201),
        );
        const after = await readFamily(branchId);
        expect(after.familyBranches[0].items).toMatchObject([
          {
            id: branchId,
            partner: null,
            children: [{ id: pelos, parentIds: [zeus] }],
          },
        ]);
        expect(await f.manual.list(zeus, 10)).toEqual([]);
        await decide(manualRequestId(pending), 'third').expect(404);
        await decide(manualRequestId(pending), 'new-tutor').expect(200);
        expect(
          (await readFamily(branchId)).familyBranches[2].items[0].partner,
        ).toMatchObject({ type: 'MANUAL' });
      });
    });

    it('lets Pelos get a decision from each parent once and completes their shared branch', async () => {
      useThreeOwners();
      await requestFirstParent(313, zeus, 'stranger').expect(403);
      const response = await requestFirstParent().expect(201);
      const first = response.body as {
        id: string;
        familyChild: { familyBranchId: string };
      };
      expect(first).toMatchObject({
        status: 'PENDING',
        source: { animalId: pelos },
        target: { animalId: zeus },
        familyChild: {
          initiatedByChild: true,
          child: { id: pelos },
          partner: null,
        },
      });
      const branchId = first.familyChild.familyBranchId;
      const pendingFirst = await readFamily(branchId);
      expect(
        pendingFirst.familyBranches.every(({ items }) => !items.length),
      ).toBe(true);
      expect(
        pendingFirst.registeredLinks.every(({ items }) => !items.length),
      ).toBe(true);
      await requestFirstParent(314, athena).expect(409);
      await requestFirstParent().expect(200, first);
      await decide(first.id, 'third').expect(403);
      const firstAccepted = await decide(first.id, 'owner').expect(200);
      await decide(first.id, 'owner').expect(200, firstAccepted.body as object);
      await requestFirstParent().expect(200, first);
      await requestFirstParent(314, athena).expect(409);

      const afterFirst = await readFamily(branchId);
      const [branch] = afterFirst.familyBranches[0].items;
      expect(branch).toMatchObject({
        id: branchId,
        root: { id: zeus },
        partner: null,
        children: [{ id: pelos, parentIds: [zeus] }],
      });
      expect(afterFirst.familyBranches[2].items).toEqual([branch]);

      const second = await selectPartner(pelos, 'third', branchId).expect(201);
      const secondId = requestIdOf(second);
      await get(`${requestsPath}/${secondId}`, 'owner')
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            status: 'PENDING',
            familyPartner: { approvals: { required: 1, canDecide: false } },
          });
        });
      await decide(secondId, 'owner').expect(403);
      const pendingSecond = await readFamily(branchId);
      expect(pendingSecond.familyBranches[0].items[0]).toMatchObject({
        partner: null,
        pendingPartner: { requestId: secondId, candidate: { id: athena } },
        children: [{ id: pelos, parentIds: [zeus] }],
      });
      const secondAccepted = await decide(secondId, 'other').expect(200);
      expect(secondAccepted.body).toMatchObject({
        status: 'ACCEPTED',
        familyPartner: { familyBranchId: branchId, approvals: { accepted: 1 } },
      });
      expect(
        (secondAccepted.body as { familyPartner: unknown }).familyPartner,
      ).not.toHaveProperty('childRequestIds');
      await decide(secondId, 'other').expect(
        200,
        secondAccepted.body as object,
      );
      await selectPartner(pelos, 'third', branchId).expect(
        200,
        second.body as object,
      );
      await expectConfirmedFamily(branchId);
      await get(requestsPath, 'third')
        .query({ direction: 'OUTGOING', familyBranchId: branchId })
        .expect(200)
        .expect(({ body }) => {
          expect((body as { items: unknown[] }).items).toHaveLength(2);
          expect(body).toMatchObject({
            items: [
              expect.objectContaining({ status: 'ACCEPTED' }),
              expect.objectContaining({ status: 'ACCEPTED' }),
            ],
          });
        });
    });

    it.each(['REJECT', 'CANCEL'])(
      'leaves no branch after a first-parent %s',
      async (outcome) => {
        useThreeOwners();
        const pending = await requestFirstParent().expect(201);
        const id = requestIdOf(pending);
        if (outcome === 'REJECT')
          await decide(id, 'owner', 'REJECT').expect(200);
        else await post(`${requestsPath}/${id}/cancel`, 'third').expect(200);
        const { items } = (await get(branches(pelos), 'third').expect(200))
          .body as { items: unknown[] };
        expect(items).toEqual([]);
        expect(f.familyBranches).toEqual([]);
        expect(f.linkRows).toEqual([]);
        await requestFirstParent(314).expect(201);
      },
    );

    it('requires the current first parent tutor if Silvestre was transferred after accepting Pelos', async () => {
      useThreeOwners();
      const pending = await requestFirstParent().expect(201);
      const { id, familyChild } = pending.body as {
        id: string;
        familyChild: { familyBranchId: string };
      };
      await decide(id, 'owner').expect(200);
      f.animals[0].ownerId = 'new-owner';
      const second = await selectPartner(
        pelos,
        'third',
        familyChild.familyBranchId,
      ).expect(201);
      expect(second.body).toMatchObject({
        familyPartner: { approvals: { required: 2 } },
      });
      await decide(requestIdOf(second), 'other')
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({ status: 'PENDING' });
        });
      await decide(requestIdOf(second), 'new-owner')
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({ status: 'ACCEPTED' });
        });
    });

    it('completes the PDF flow when Athena accepts once, using the original consent of Pelos', async () => {
      const branchId = await linkFirstChild();
      const proposed = await selectPartner(zeus, 'owner', branchId).expect(201);
      const requestId = requestIdOf(proposed);
      expect(proposed.body).toMatchObject({
        status: 'PENDING',
        familyPartner: {
          familyBranchId: branchId,
          initiatorAnimalId: zeus,
          children: [{ id: pelos }],
          approvals: { required: 1, accepted: 0, canDecide: false },
        },
      });
      const pending = await readFamily(branchId);
      expect(pending.familyBranches[0].items[0]).toMatchObject({
        id: branchId,
        partner: null,
        pendingPartner: { requestId, candidate: { id: athena } },
        children: [{ id: pelos, parentIds: [zeus] }],
      });
      expect(pending.registeredLinks[1].items).toEqual([]);
      await get(`${requestsPath}/${requestId}`, 'third')
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            familyPartner: { approvals: { canDecide: false } },
          });
        });
      await decide(requestId, 'third').expect(403);
      await get(`${requestsPath}/${requestId}`, 'stranger').expect(404);
      const resolved = await decide(requestId, 'other').expect(200);
      expect(resolved.body).toMatchObject({ status: 'ACCEPTED' });
      expect(
        (resolved.body as { familyPartner: unknown }).familyPartner,
      ).not.toHaveProperty('childRequestIds');
      await decide(requestId, 'other').expect(200, resolved.body as object);
      await selectPartner(zeus, 'owner', branchId).expect(
        200,
        proposed.body as object,
      );
      const after = await expectConfirmedFamily(branchId);
      expect(after.requests.items.map(({ status }) => status)).toEqual([
        'ACCEPTED',
        'ACCEPTED',
      ]);
    });

    it.each([
      [pelos, 'third', 'owner', 'other'],
      [athena, 'other', 'third', 'owner'],
      [zeus, 'owner', 'other', 'third'],
    ])(
      'uses one request for all current approvals when %s initiates',
      async (initiator, owner, firstApprover, lastApprover) => {
        const hasPriorConsent = initiator !== zeus;
        const branchId = await linkFirstChild(hasPriorConsent);
        const send = () =>
          initiator === athena
            ? selectFamilyByAnimals(athena, owner)
            : selectPartner(initiator, owner, branchId);
        if (initiator === athena) {
          await selectFamilyByAnimals(athena, 'stranger').expect(403);
          await selectFamilyByAnimals(athena, owner, foreign).expect(404);
        }
        const proposed = await send().expect(201);
        const requestId = requestIdOf(proposed);
        expect(proposed.body).toMatchObject({
          familyPartner: {
            initiatorAnimalId: initiator,
            approvals: { required: 2, accepted: 0 },
          },
        });
        await get(requestsPath, lastApprover)
          .query({
            direction: 'INCOMING',
            familyBranchId: branchId,
            status: 'PENDING',
          })
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({
              items: [
                {
                  id: requestId,
                  familyPartner: { approvals: { canDecide: true } },
                },
              ],
            });
          });
        await decide(requestId, firstApprover)
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({
              status: 'PENDING',
              familyPartner: { approvals: { accepted: 1, canDecide: false } },
            });
          });
        const partial = await readFamily(branchId);
        expect(partial.familyBranches[0].items[0]).toMatchObject({
          partner: null,
          children: [{ id: pelos, parentIds: [zeus] }],
        });
        expect(partial.registeredLinks[1].items).toEqual([]);
        await decide(requestId, lastApprover)
          .expect(200)
          .expect(({ body }) => {
            expect(body).toMatchObject({ status: 'ACCEPTED' });
          });
        await send().expect(200, proposed.body as object);
        const after = await expectConfirmedFamily(branchId);
        expect(
          new Set(after.requests.items.map(({ status }) => status)),
        ).toEqual(new Set(['ACCEPTED']));
      },
    );

    it.each(['REJECT', 'CANCEL', 'OWNER_CHANGED'])(
      'leaves the original parent and releases the slot on %s',
      async (outcome) => {
        const branchId = await linkFirstChild();
        const proposed = await selectPartner(pelos, 'third', branchId).expect(
          201,
        );
        const requestId = requestIdOf(proposed);
        await decide(requestId, 'owner').expect(200);
        if (outcome === 'REJECT')
          await decide(requestId, 'other', 'REJECT').expect(200);
        if (outcome === 'CANCEL')
          await post(`${requestsPath}/${requestId}/cancel`, 'third').expect(
            200,
          );
        if (outcome === 'OWNER_CHANGED') {
          f.animals[2].ownerId = 'new-tutor';
          owners[2] = 'new-tutor';
          await decide(requestId, 'other').expect(409);
        }
        const after = await readFamily(branchId);
        const [branch] = after.familyBranches[0].items;
        expect(branch).toMatchObject({
          id: branchId,
          partner: null,
          children: [{ id: pelos, parentIds: [zeus] }],
        });
        expect(branch).not.toHaveProperty('pendingPartner');
        expect(after.registeredLinks[1].items).toEqual([]);
        expect(
          after.registeredLinks[2].items.map(
            ({ relationship }) => relationship,
          ),
        ).toEqual(['FATHER']);
      },
    );

    it('confirms the same family when the external pair is approved first', async () => {
      owners = ['owner', 'other', 'third'];
      f.animals[1].ownerId = 'other';
      f.animals[2].ownerId = 'third';
      const { id: branchId } = branchOf(
        await post(branches(zeus), 'owner', 301).send({}).expect(201),
      );
      const partnerPath = `${branches(zeus)}/${branchId}/partner-requests`;
      const pair = await post(partnerPath, 'owner', 302)
        .send({ candidateAnimalId: athena })
        .expect(201);
      await decide(requestIdOf(pair), 'other').expect(200);
      const childPath = endpoint(athena, 'family-child-requests');
      const childBody = { familyBranchId: branchId, child: registered(pelos) };
      const pending = await post(childPath, 'other', 303)
        .send(childBody)
        .expect(201);
      await post(childPath, 'other', 303)
        .send(childBody)
        .expect(200, pending.body as object);
      await decide(requestIdOf(pending), 'third').expect(200);
      await decide(requestIdOf(pending), 'third').expect(200);
      const partial = await readFamily(branchId);
      expect(partial.familyBranches[2].items).toEqual([]);
      expect(partial.registeredLinks[2].items).toEqual([]);
      await decide(requestIdOf(pending), 'owner').expect(200);
      await decide(requestIdOf(pending), 'owner').expect(200);
      await expectConfirmedFamily(branchId);
    });

    it('paginates one canonical pair across two branches and a stored link', async () => {
      const first = branchOf(
        await post(branches(zeus), 'owner', 301)
          .send({ child: registered(pelos) })
          .expect(201),
      );
      const second = branchOf(
        await post(branches(zeus), 'owner', 302).send({}).expect(201),
      );
      for (const [index, { id }] of [first, second].entries()) {
        await post(`${branches(zeus)}/${id}/partner`, 'owner', 303 + index)
          .send(registered(athena))
          .expect(201);
      }
      for (const row of f.familyBranches) delete row.partnerConfirmedAt;
      const pair = registeredLink(
        { id: zeus, sex: '' },
        { id: athena, sex: '' },
        'PARTNER',
        at,
      );
      const projected = (await get(endpoint(athena)).expect(200)).body as {
        items: RegisteredGenealogyLinkView[];
      };
      const projectedPairs = projected.items.filter(
        ({ relationship }) => relationship === 'PARTNER',
      );
      expect(projectedPairs).toHaveLength(1);
      expect(projectedPairs[0]).toMatchObject({
        id: pair._id,
        relativeAnimalId: zeus,
        relationship: 'PARTNER',
      });
      expect(projectedPairs[0]).not.toHaveProperty('createdAt');
      f.linkRows.push(pair);
      const page = (await get(endpoint(zeus)).query({ limit: 1 }).expect(200))
        .body as {
        items: RegisteredGenealogyLinkView[];
        nextCursor: string;
      };
      const next = (
        await get(endpoint(zeus))
          .query({ limit: 1, cursor: page.nextCursor })
          .expect(200)
      ).body as {
        items: RegisteredGenealogyLinkView[];
        nextCursor?: string;
      };
      const combined = [...page.items, ...next.items];
      expect(
        combined.find(({ relationship }) => relationship === 'PARTNER'),
      ).toMatchObject({ id: pair._id, createdAt: at });
      expect(combined.map(({ id }) => id)).toHaveLength(2);
      expect(new Set(combined.map(({ id }) => id)).size).toBe(2);
      expect(next.nextCursor).toBeUndefined();
    });
  });
  const unlink = (
    animal: string,
    relative: string,
    relationship: string,
    actor = 'owner',
  ) =>
    request(app.getHttpServer())
      .delete(endpoint(animal) + '/' + relative)
      .set('Authorization', `Bearer ${actor}`)
      .query({ relationship });
  const link = (
    animal: string,
    relativeAnimalId: string,
    relationship: string,
    familyPartnerId?: string,
  ) =>
    request(app.getHttpServer())
      .post(endpoint(animal))
      .set('Authorization', 'Bearer owner')
      .send({ relativeAnimalId, relationship, familyPartnerId });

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
      sex: 'MALE',
      species: 'CAT',
      birthDate: '2022-08-10',
      isAlive: true,
      deathDate: null,
      ownerName: 'Lorena Villa',
      ownerEmail: 'l***@e***',
      profilePictureUrl: signedPhoto,
    });
    expect(f.lookup).toHaveBeenCalledWith(
      { code: 'AR-F004' },
      expect.objectContaining({
        projection: {
          _id: 0,
          id: 1,
          name: 1,
          code: 1,
          ownerId: 1,
          profilePictureUrl: 1,
          sex: 1,
          species: 1,
          birthDate: 1,
          unknownBirthDate: 1,
          approximateAgeMinMonths: 1,
          approximateAgeMaxMonths: 1,
          isActive: 1,
          deactivationReason: 1,
          deathDate: 1,
          deactivatedAt: 1,
        },
      }),
    );
    expect(f.photoStorage.signAnimalMediaDownload).toHaveBeenCalledWith(
      foreignPhotoKey,
    );
    await link(child, foreign, 'SIBLING').expect(403);
    expect(f.linkRows).toHaveLength(0);
  });

  it.each([
    ['Fallecimiento del paciente', '2026-11-01', false, '2026-11-01'],
    ['Fallecimiento del paciente', undefined, false, null],
    ['Fallecimiento del paciente', '2026-02-30', false, null],
    ['Historia duplicada', undefined, true, null],
  ])(
    'returns a civil life status by exact code for inactive records (%s, %s)',
    async (deactivationReason, deathDate, isAlive, expectedDeathDate) => {
      Object.assign(f.animals[3], {
        isActive: false,
        deactivationReason,
        deathDate,
        birthDate: '2022-08-10T00:00:00.000Z',
      });
      const response = await get(endpoint(child, 'registered-animals'))
        .query({ code: 'AR-F004' })
        .expect(200);
      expect(response.body).toMatchObject({
        birthDate: '2022-08-10',
        isAlive,
        deathDate: expectedDeathDate,
      });
      expect(response.body).not.toHaveProperty('deactivationReason');
    },
  );

  it('omits birthDate in the exact preview when the record marks it unknown', async () => {
    Object.assign(f.animals[3], { unknownBirthDate: true });
    const response = await get(endpoint(child, 'registered-animals'))
      .query({ code: 'AR-F004' })
      .expect(200);
    expect(response.body).not.toHaveProperty('birthDate');
  });

  it.each([
    ['2022-08-10T00:00:00.000Z', false, '2022-08-10'],
    ['2022-08-10', true, undefined],
    ['2022-02-30', false, undefined],
  ])(
    'uses the same birthDate contract in both searches (%s, unknown: %s)',
    async (birthDate, unknownBirthDate, expected) => {
      Object.assign(f.animals[3], { birthDate, unknownBirthDate });
      const path = endpoint(child, 'registered-animals');
      const exact = await get(path).query({ code: 'AR-F004' }).expect(200);
      const prefix = await get(path).query({ q: 'AR-F00' }).expect(200);
      const items = (prefix.body as { items: { id: string }[] }).items;
      const candidate = items.find(({ id }) => id === foreign);
      expect(candidate).toMatchObject({ id: foreign, species: 'CAT' });
      if (expected) {
        expect(exact.body).toHaveProperty('birthDate', expected);
        expect(candidate).toHaveProperty('birthDate', expected);
      } else {
        expect(exact.body).not.toHaveProperty('birthDate');
        expect(candidate).not.toHaveProperty('birthDate');
      }
    },
  );

  it.each([
    [undefined, undefined],
    ['2022-08-10', true],
  ])(
    'returns the saved approximate age in both searches (date: %s, unknown: %s)',
    async (birthDate, unknownBirthDate) => {
      const range = { approximateAgeMinMonths: 0, approximateAgeMaxMonths: 6 };
      Object.assign(f.animals[3], { birthDate, unknownBirthDate, ...range });
      const path = endpoint(child, 'registered-animals');
      const exact = await get(path).query({ code: 'AR-F004' }).expect(200);
      const prefix = await get(path).query({ q: 'AR-F004' }).expect(200);
      const [candidate] = (prefix.body as { items: object[] }).items;
      const expected = { id: foreign, unknownBirthDate: true, ...range };
      for (const preview of [exact.body as object, candidate]) {
        expect(preview).toMatchObject(expected);
        expect(preview).not.toHaveProperty('birthDate');
      }
      expect(f.findAnimalRows).toHaveBeenCalledWith(
        { code: { $gte: 'AR-F004', $lt: 'AR-F004:' }, id: { $ne: child } },
        expect.objectContaining({
          projection: expect.objectContaining({
            unknownBirthDate: 1,
            approximateAgeMinMonths: 1,
            approximateAgeMaxMonths: 1,
          }) as unknown,
        }),
      );
    },
  );

  it('keeps the exact birthDate when a previous estimate is still stored', async () => {
    Object.assign(f.animals[3], {
      approximateAgeMinMonths: 6,
      approximateAgeMaxMonths: 12,
    });
    const response = await get(endpoint(child, 'registered-animals'))
      .query({ code: 'AR-F004' })
      .expect(200);
    expect(response.body).toHaveProperty('birthDate', '2022-08-10');
    expect(response.body).not.toHaveProperty('approximateAgeMinMonths');
    expect(response.body).not.toHaveProperty('approximateAgeMaxMonths');
  });

  it('recovers the Colombian date from a legacy inactivation in search and connected nodes', async () => {
    Object.assign(f.animals[1], {
      isActive: false,
      deactivationReason: 'Fallecimiento del paciente',
      deactivatedAt: new Date('2026-11-12T03:00:00.000Z'),
    });
    await link(mother, child, 'CHILD').expect(201);
    const expected = { isAlive: false, deathDate: '2026-11-11' };
    const path = endpoint(mother, 'registered-animals');
    expect(
      (await get(path).query({ code: 'AR-F002' }).expect(200)).body,
    ).toMatchObject(expected);
    expect((await get(endpoint(mother)).expect(200)).body).toMatchObject({
      items: [{ animal: expected }],
    });
    expect(
      (await get(connected(mother, child)).expect(200)).body,
    ).toMatchObject({ animal: expected });
  });

  it('returns every match in code order without including the source animal', async () => {
    const path = endpoint(child, 'registered-animals');
    const matchingCodes = Array.from(
      { length: 63 },
      (_, index) => `AR-F01${String(index).padStart(2, '0')}`,
    );
    for (const [index, code] of [...matchingCodes].reverse().entries())
      f.animals.push({
        id: uuid(100 + index),
        code,
        name: 'Familiar',
        sex: 'Hembra',
        species: 'CAT',
        ownerId: 'other',
      });
    await get(path, 'other').query({ q: 'AR-F00' }).expect(403);
    await get(path).query({ q: 'AR-' }).expect(400);
    await get(path).query({ q: 'AR-FX' }).expect(400);
    for (const q of [' ar-f ', 'AR-F0']) {
      await get(path)
        .query({ q })
        .expect(200)
        .expect(({ body }) => {
          const { items } = body as { items: Array<{ code: string }> };
          expect(items.map(({ code }) => code)).toEqual([
            'AR-F001',
            'AR-F003',
            'AR-F004',
            ...matchingCodes,
          ]);
        });
    }
    await get(path).query({ q: 'AR-F00', code: 'AR-F004' }).expect(400);
    await get(path).expect(400);
    await get(path).query({ q: 'AR-E00' }).expect(200, { items: [] });
    await get(path)
      .query({ q: ' ar-f00 ' })
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: Array<{ code: string }> };
        expect(items.map((item) => item.code)).toEqual([
          'AR-F001',
          'AR-F003',
          'AR-F004',
        ]);
        expect(items[2]).toEqual({
          id: foreign,
          name: 'Cedro',
          code: 'AR-F004',
          sameOwner: false,
          sex: 'MALE',
          species: 'CAT',
          birthDate: '2022-08-10',
          isAlive: true,
          deathDate: null,
          ownerName: 'Lorena Villa',
          ownerEmail: 'l***@e***',
          profilePictureUrl: signedPhoto,
        });
      });
    await get(path)
      .query({ q: 'AR-F01' })
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: Array<{ code: string }> };
        expect(items.map((item) => item.code)).toEqual(matchingCodes);
      });
  });

  it('omits a photo outside the relative’s profile path or when signing fails', async () => {
    const path = endpoint(child, 'registered-animals');
    const expected = {
      id: foreign,
      name: 'Cedro',
      code: 'AR-F004',
      sameOwner: false,
      sex: 'MALE',
      species: 'CAT',
      birthDate: '2022-08-10',
      isAlive: true,
      deathDate: null,
      ownerName: 'Lorena Villa',
      ownerEmail: 'l***@e***',
    };
    f.animals[3].profilePictureUrl = storedForeignPhoto.replace(foreign, child);
    await get(path).query({ code: 'AR-F004' }).expect(200, expected);
    expect(f.photoStorage.signAnimalMediaDownload).not.toHaveBeenCalled();
    f.animals[3].profilePictureUrl = storedForeignPhoto;
    f.photoStorage.signAnimalMediaDownload.mockRejectedValueOnce(
      new Error('Signing failed'),
    );
    await get(path).query({ code: 'AR-F004' }).expect(200, expected);
  });

  it('uses stored species for both searches and returns null for unrecognized data', async () => {
    const path = endpoint(child, 'registered-animals');
    f.animals[3].species = 'PERRO';
    await get(path)
      .query({ code: 'AR-F004' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id: foreign, species: 'DOG' });
      });
    f.animals[3].species = '';
    await get(path)
      .query({ q: 'AR-F004' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ items: [{ id: foreign, species: null }] });
      });
  });

  it.each(['PARENT', 'CHILD', 'SIBLING', 'PARTNER'])(
    'rejects a direct %s link across species',
    async (relationship) => {
      f.animals[0].species = 'DOG';
      await link(child, mother, relationship)
        .expect(409)
        .expect(({ body }) => {
          expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_MISMATCH' });
        });
      expect(f.linkRows).toHaveLength(0);
    },
  );

  it('rejects a direct link when a registered species cannot be verified', async () => {
    f.animals[0].species = '';
    await link(child, mother, 'SIBLING')
      .expect(409)
      .expect(({ body }) => {
        expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_UNKNOWN' });
      });
    expect(f.linkRows).toHaveLength(0);
  });

  it('keeps explicit siblings independent without a shared parent', async () => {
    await link(child, mother, 'SIBLING').expect(201);
    await link(child, grandchild, 'SIBLING').expect(201);
    await link(mother, child, 'SIBLING').expect(200);
    expect(f.linkRows).toHaveLength(2);
    expect(f.noticeRows()).toHaveLength(2);
    expect(f.noticeRows()[0]).toMatchObject({
      animalId: child,
      userId: 'owner',
      title: 'Vínculo de hermanos establecido',
      text: 'Pino y Madera ahora son hermanos.',
      type: 'ANIMAL_GENEALOGY_LINK_ADDED',
      genealogyAddition: {
        relationship: 'SIBLING',
        relativeAnimalId: mother,
        sourceName: 'Pino',
        targetName: 'Madera',
      },
    });
    expect(f.outboxRows()).toHaveLength(2);
    expect(f.outboxRows()[0]).toMatchObject({
      notificationId: f.noticeRows()[0]._id,
      userId: 'owner',
      pushProtocol: 'GENEALOGY_ADDITION_V1',
    });
    await get(endpoint(mother))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          items: [{ relativeAnimalId: child, relationship: 'SIBLING' }],
        });
      });
    await unlink(mother, child, 'SIBLING').expect(204);
    expect(f.linkRows).toHaveLength(1);
    await get(endpoint(child))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          items: [{ relativeAnimalId: grandchild, relationship: 'SIBLING' }],
        });
      });
  });

  it('uses a single link and displays inverse parental and symmetric relationships', async () => {
    await link(child, mother, 'FATHER').expect(400);
    await link(child, mother, 'PARENT')
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({ relationship: 'MOTHER' });
      });
    await link(child, mother, 'MOTHER').expect(200);
    await link(mother, child, 'CHILD').expect(200);
    await link(child, grandchild, 'SIBLING').expect(201);
    await link(grandchild, child, 'SIBLING').expect(200);
    await link(mother, mother, 'PARTNER').expect(400);
    expect(f.linkRows).toHaveLength(2);
    const row = f.animals[1];
    Object.assign(row, {
      birthDate: '2023-10-03',
      isActive: false,
      deactivationReason: 'Fallecimiento del paciente',
      deathDate: '2025-01-15',
    });
    expect((await get(endpoint(mother)).expect(200)).body).toMatchObject({
      items: [
        {
          relativeAnimalId: child,
          relationship: 'CHILD',
          animal: {
            id: child,
            name: 'Pino',
            code: 'AR-F002',
            birthDate: '2023-10-03',
            isAlive: false,
            deathDate: '2025-01-15',
          },
        },
      ],
    });
    expect(
      (await get(connected(mother, child)).expect(200)).body,
    ).toMatchObject({
      animal: { id: child, isAlive: false, deathDate: '2025-01-15' },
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

  it('links a mother to an existing child and preserves the confirmed father', async () => {
    await link(child, grandchild, 'CHILD').expect(201);
    await link(grandchild, mother, 'MOTHER').expect(201);
    await link(grandchild, mother, 'MOTHER').expect(200);
    const { items } = (await get(endpoint(grandchild)).expect(200)).body as {
      items: Array<{ relativeAnimalId: string; relationship: string }>;
    };
    expect(items).toHaveLength(2);
    expect(items).toContainEqual(
      expect.objectContaining({
        relativeAnimalId: child,
        relationship: 'FATHER',
      }),
    );
    expect(items).toContainEqual(
      expect.objectContaining({
        relativeAnimalId: mother,
        relationship: 'MOTHER',
      }),
    );
  });

  it('adds a registered child to both parents of a confirmed pair and replays without duplicates', async () => {
    await link(mother, child, 'PARTNER').expect(201);
    await link(child, grandchild, 'CHILD', mother)
      .expect(201)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          relativeAnimalId: grandchild,
          relationship: 'CHILD',
        });
      });
    await link(mother, grandchild, 'CHILD', child).expect(200);
    expect(f.linkRows).toHaveLength(3);
    const { items } = (await get(endpoint(grandchild)).expect(200)).body as {
      items: Array<{ relativeAnimalId: string; relationship: string }>;
    };
    expect(items).toContainEqual(
      expect.objectContaining({
        relativeAnimalId: mother,
        relationship: 'MOTHER',
      }),
    );
    expect(items).toContainEqual(
      expect.objectContaining({
        relativeAnimalId: child,
        relationship: 'FATHER',
      }),
    );
  });

  it('keeps the existing child link and adds the missing parent exactly once', async () => {
    await link(mother, child, 'PARTNER').expect(201);
    await link(mother, grandchild, 'CHILD').expect(201);
    await link(mother, grandchild, 'CHILD', child).expect(201);
    await link(mother, grandchild, 'CHILD', child).expect(200);
    expect(f.linkRows).toHaveLength(3);
  });

  it('lets one registered parent have multiple children with each confirmed partner', async () => {
    const secondPartner = uuid(20);
    const firstFamily = [grandchild, uuid(21)];
    const secondFamily = [uuid(22), uuid(23)];
    for (const [index, id] of [
      secondPartner,
      uuid(21),
      ...secondFamily,
    ].entries()) {
      f.animals.push({
        id,
        name: `Familiar ${index}`,
        code: `AR-F02${index}`,
        species: 'CAT',
        sex: 'Hembra',
        ownerId: 'owner',
      });
    }
    await link(child, mother, 'PARTNER').expect(201);
    await link(child, secondPartner, 'PARTNER').expect(201);
    await expect(
      f.store.hasConfirmedPartnerPair(secondPartner, child),
    ).resolves.toBe(true);
    await expect(
      f.store.hasConfirmedPartnerPair(mother, secondPartner),
    ).resolves.toBe(false);
    for (const id of firstFamily)
      await link(child, id, 'CHILD', mother).expect(201);
    for (const id of secondFamily)
      await link(child, id, 'CHILD', secondPartner).expect(201);
    for (const [parent, expected] of [
      [child, [...firstFamily, ...secondFamily]],
      [mother, firstFamily],
      [secondPartner, secondFamily],
    ] as const) {
      const { items } = (await get(endpoint(parent)).expect(200)).body as {
        items: Array<{ relativeAnimalId: string; relationship: string }>;
      };
      expect(
        items
          .filter(({ relationship }) => relationship === 'CHILD')
          .map(({ relativeAnimalId }) => relativeAnimalId)
          .sort(),
      ).toEqual([...expected].sort());
    }
    expect(f.linkRows).toHaveLength(10);
  });

  it('requires a confirmed pair, three owned animals and an available reservation state', async () => {
    await link(mother, grandchild, 'CHILD', child).expect(409);
    await link(mother, grandchild, 'CHILD', foreign).expect(403);
    await link(mother, foreign, 'CHILD', child).expect(403);
    await link(mother, grandchild, 'SIBLING', child).expect(400);
    await link(mother, grandchild, 'CHILD', grandchild).expect(400);
    expect(f.linkRows).toHaveLength(0);
    await link(mother, child, 'PARTNER').expect(201);
    f.reserved.add(child);
    await link(mother, grandchild, 'CHILD', child).expect(409);
    expect(f.linkRows).toHaveLength(1);
  });

  it('leaves neither proposed parent link if the second one would make a cycle', async () => {
    await link(mother, child, 'PARTNER').expect(201);
    await link(grandchild, child, 'CHILD').expect(201);
    const before = [...f.linkRows];
    await link(mother, grandchild, 'CHILD', child).expect(409);
    expect(f.linkRows).toEqual(before);
  });

  it('prevents a legacy write from attaching a parent outside a persistent branch', async () => {
    f.familyBranches.push({
      root: { type: 'REGISTERED', id: child, name: 'Pino' },
      partner: null,
      children: [{ type: 'REGISTERED', id: grandchild, name: 'Nogal' }],
    });
    await link(child, grandchild, 'CHILD').expect(201);
    await link(mother, grandchild, 'CHILD').expect(409);
    expect(f.linkRows).toHaveLength(1);
  });

  it('allows either owner to remove only the selected registered link and keeps the historical snapshot', async () => {
    await f.store.saveLink(
      registeredLink(
        { id: child, sex: 'Macho' },
        { id: foreign, sex: 'Macho' },
        'SIBLING',
        at,
      ),
    );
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
    await unlink(foreign, child, 'SIBLING').expect(403);
    f.reserved.add(foreign);
    await unlink(child, foreign, 'SIBLING').expect(409);
    await unlink(foreign, child, 'SIBLING', 'other').expect(409);
    f.reserved.delete(foreign);
    await unlink(foreign, child, 'SIBLING', 'other').expect(204);
    await unlink(child, foreign, 'SIBLING').expect(204);
    await get(connected(child, foreign)).expect(404);
    await get(endpoint(foreign), 'other').expect(200, {
      animalId: foreign,
      items: [],
    });
    expect((await get(endpoint(child)).expect(200)).body).toMatchObject({
      items: [{ relativeAnimalId: mother, relationship: 'MOTHER' }],
    });
    const snapshot = await get(
      `/animal-ownership-history/${periodId}/genealogy/registered-links`,
    ).expect(200);
    const archived = snapshot.body as { items: RegisteredGenealogyLinkView[] };
    expect(archived.items).toContainEqual(
      expect.objectContaining({
        relativeAnimalId: foreign,
        relationship: 'SIBLING',
      }),
    );
  });

  it('ends a branch-only partnership while preserving both parents of shared children', async () => {
    const firstParent = {
      id: mother,
      name: 'Madera',
      type: 'REGISTERED',
    } as const;
    const secondParent = {
      id: foreign,
      name: 'Cedro',
      type: 'REGISTERED',
    } as const;
    const member = { id: child, name: 'Pino', type: 'REGISTERED' } as const;
    f.familyBranches.push(
      {
        _id: uuid(91),
        root: firstParent,
        partner: secondParent,
        children: [member],
        revision: 1,
      },
      { _id: uuid(92), root: firstParent, partner: secondParent, revision: 1 },
      { _id: uuid(93), root: firstParent, partner: null, revision: 1 },
    );
    await link(mother, child, 'CHILD').expect(201);
    await f.store.saveLink(
      registeredLink(
        { id: foreign, sex: 'Macho' },
        { id: child, sex: 'Macho' },
        'CHILD',
        at,
      ),
    );
    await get(connected(mother, foreign)).expect(200);
    await unlink(foreign, mother, 'PARTNER', 'other').expect(204);
    await unlink(mother, foreign, 'PARTNER').expect(204);
    await get(connected(mother, foreign)).expect(404);
    await get(connected(mother, foreign)).query({ via: child }).expect(200);
    expect(f.familyBranches[0]).toMatchObject({
      root: firstParent,
      partner: null,
      children: [{ ...member, parentIds: [mother, foreign] }],
      revision: 2,
    });
    expect(f.familyBranches[0].partnershipEnded).toBeUndefined();
    expect(f.familyBranches[1]).toMatchObject({ partner: null, revision: 2 });
    expect(f.familyBranches[2]).toMatchObject({ partner: null, revision: 1 });
    const response = await get(endpoint(child)).expect(200);
    const links = response.body as { items: RegisteredGenealogyLinkView[] };
    expect(
      links.items.map(({ relativeAnimalId }) => relativeAnimalId).sort(),
    ).toEqual([mother, foreign].sort());
    await unlink(mother, child, 'CHILD').expect(204);
    await unlink(foreign, child, 'CHILD', 'other').expect(204);
    expect(f.familyBranches[0]).toMatchObject({ partner: null, revision: 4 });
    expect(f.familyBranches[0].children).toBeUndefined();
    expect(f.familyBranches[0].partnershipEnded).toBeUndefined();
  });

  it('removes one branch parent and retains the other until a deliberate relink', async () => {
    const firstParent = {
      id: mother,
      name: 'Madera',
      type: 'REGISTERED',
    } as const;
    const secondParent = {
      id: grandchild,
      name: 'Nogal',
      type: 'REGISTERED',
    } as const;
    const member = { id: child, name: 'Pino', type: 'REGISTERED' } as const;
    f.familyBranches.push({
      _id: uuid(95),
      root: firstParent,
      partner: secondParent,
      children: [member],
      revision: 1,
    });
    await link(mother, child, 'CHILD').expect(201);
    await link(grandchild, child, 'CHILD').expect(201);
    await unlink(child, mother, 'FATHER').expect(204);
    expect(f.familyBranches[0].revision).toBe(1);
    await unlink(child, mother, 'MOTHER').expect(204);
    await unlink(child, mother, 'MOTHER').expect(204);
    expect(f.familyBranches[0]).toMatchObject({
      children: [{ ...member, parentIds: [grandchild] }],
      revision: 2,
    });
    expect((await get(endpoint(child)).expect(200)).body).toMatchObject({
      items: [{ relativeAnimalId: grandchild, relationship: 'FATHER' }],
    });
    await link(mother, child, 'CHILD').expect(201);
    expect(f.familyBranches[0]).toMatchObject({
      children: [{ ...member, parentIds: [grandchild, mother] }],
      revision: 3,
    });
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
    f.ownershipPeriods.push({
      animalId: child,
      ownerId: 'owner',
      status: 'CLOSED',
    });
    await f.store.saveLink(
      registeredLink(
        { id: child, sex: 'Macho' },
        { id: foreign, sex: 'Macho' },
        'SIBLING',
        at,
      ),
    );
    const historic = `/animal-ownership-history/${periodId}/genealogy/registered-links`;
    await get(historic, 'other').expect(404);
    await get(endpoint(child)).expect(403);
    await get(connected(child, mother)).expect(403);
    await get(connected(mother, child)).expect(404);
    await get(connected(mother, foreign)).query({ via: child }).expect(404);
    await get(connected(child, mother), 'other').expect(200);
    expect((await get(historic).expect(200)).body).toMatchObject({
      readOnly: true,
      capturedAt: at,
      items: [{ relationship: 'MOTHER', animal: { name: 'Madera' } }],
    });
    const current = await get(endpoint(child), 'other').expect(200);
    const live = current.body as { items: RegisteredGenealogyLinkView[] };
    expect(
      live.items.map(({ relationship, animal }) => [
        relationship,
        animal?.name,
      ]),
    ).toEqual(
      expect.arrayContaining([
        ['MOTHER', 'Madera actualizada'],
        ['SIBLING', 'Cedro'],
      ]),
    );
    f.animals[1].ownerId = 'owner';
    await get(connected(mother, child)).expect(200);
  });

  it('expands confirmed connections by path and paginates with the visible owner name', async () => {
    f.animals[1].ownerId = 'other';
    f.animals[2].ownerId = 'other';
    await f.store.saveLink(
      registeredLink(
        { id: mother, sex: 'Hembra' },
        { id: child, sex: 'Macho' },
        'CHILD',
        at,
      ),
    );
    await f.store.saveLink(
      registeredLink(
        { id: child, sex: 'Macho' },
        { id: grandchild, sex: 'Macho' },
        'CHILD',
        at,
      ),
    );

    await get(connected(mother, grandchild)).expect(404);
    await get(connected(mother, grandchild), 'other')
      .query({ via: child })
      .expect(403);
    await get(connected(mother, grandchild))
      .query({ via: foreign })
      .expect(404);
    await get(connected(mother, grandchild)).query({ via: mother }).expect(400);
    await get(connected(mother, grandchild))
      .query({ via: 'invalid' })
      .expect(400);
    await get(connected(mother, grandchild))
      .query({ via: child })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          animal: { id: grandchild, name: 'Nogal', code: 'AR-F003' },
          items: [{ relativeAnimalId: child, relationship: 'FATHER' }],
        });
      });

    const firstResponse = await get(connected(mother, child))
      .query({ limit: 1 })
      .expect('Cache-Control', 'private, no-store')
      .expect(200);
    const first = firstResponse.body as ConnectedPage;
    expect(first).toMatchObject({
      rootAnimalId: mother,
      animal: { id: child, name: 'Pino', code: 'AR-F002' },
      readOnly: true,
      section: 'registered-links',
      items: [expect.any(Object)],
      nextCursor: first.items[0].id,
    });
    expect(first.animal).toEqual({
      id: child,
      name: 'Pino',
      code: 'AR-F002',
      ownerName: 'Lorena Villa',
      sex: 'MALE',
      isAlive: true,
      deathDate: null,
    });
    const secondResponse = await get(connected(mother, child))
      .query({ limit: 1, cursor: first.nextCursor })
      .expect(200);
    const second = secondResponse.body as ConnectedPage;
    expect(second.items).toHaveLength(1);
    expect(second.items[0].id).not.toEqual(first.items[0].id);
    expect(second).not.toHaveProperty('nextCursor');
    await get(endpoint(child)).expect(403);
    await link(child, foreign, 'PARTNER').expect(403);
  });

  it('opens a sibling directly and via the confirmed parent, and respects transfer visibility', async () => {
    restoreBranchList();
    const branchId = uuid(170);
    Object.assign(f.animals[3], {
      name: 'Perro Hijo 2',
      code: 'AR-C072',
      unknownBirthDate: true,
      approximateAgeMinMonths: 0,
      approximateAgeMaxMonths: 9,
    });
    const animalFind = jest.spyOn(
      f.connection.db!.collection('animals'),
      'find',
    );
    f.familyBranches.push({
      _id: branchId,
      id: branchId,
      revision: 1,
      root: { id: mother, type: 'REGISTERED', name: 'Madera' },
      partner: null,
      children: [
        { id: child, type: 'REGISTERED', name: 'Pino', parentIds: [mother] },
        {
          id: foreign,
          type: 'REGISTERED',
          name: 'Perro Hijo 2',
          parentIds: [mother],
        },
        { id: grandchild, type: 'REGISTERED', name: 'Nogal', parentIds: [] },
      ],
    });
    for (const via of [undefined, mother]) {
      await get(connected(child, foreign), 'owner')
        .query({ section: 'family-branches', ...(via && { via }) })
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            animal: {
              id: foreign,
              code: 'AR-C072',
              ownerName: 'Lorena Villa',
              unknownBirthDate: true,
              birthDate: null,
              approximateAgeMinMonths: 0,
              approximateAgeMaxMonths: 9,
            },
            items: [
              {
                id: branchId,
                children: [
                  { id: child },
                  { id: foreign, ownerName: 'Lorena Villa' },
                  { id: grandchild },
                ],
              },
            ],
          });
          expect((body as ConnectedPage).animal).not.toHaveProperty(
            'ownerEmail',
          );
        });
    }
    expect(animalFind).toHaveBeenCalledWith(
      { id: { $in: [child, mother, foreign] } },
      expect.objectContaining({
        projection: expect.objectContaining({
          unknownBirthDate: 1,
          approximateAgeMinMonths: 1,
          approximateAgeMaxMonths: 1,
        }) as unknown,
      }) as unknown,
    );
    Object.assign(f.animals[3], {
      birthDate: undefined,
      unknownBirthDate: undefined,
    });
    await get(connected(child, foreign), 'owner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          animal: {
            unknownBirthDate: true,
            birthDate: null,
            approximateAgeMinMonths: 0,
            approximateAgeMaxMonths: 9,
          },
        });
      });
    await get(connected(foreign, child), 'other')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          animal: { id: child, ownerName: 'Tutor propio' },
        });
        expect((body as ConnectedPage).animal).not.toHaveProperty(
          'approximateAgeMinMonths',
        );
      });
    await get(connected(child, grandchild), 'owner').expect(404);
    await get(connected(child, foreign), 'owner')
      .query({ via: grandchild })
      .expect(404);
    f.linkRows.push(
      registeredLink(
        { id: mother, sex: 'Hembra' },
        { id: foreign, sex: 'Macho' },
        'CHILD',
        at,
      ),
    );
    await get(endpoint(mother), 'owner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          items: [
            {
              relativeAnimalId: foreign,
              animal: { ownerName: 'Lorena Villa' },
            },
          ],
        });
      });

    f.animals[3].ownerId = 'third';
    f.ownershipPeriods.push({
      animalId: foreign,
      ownerId: 'other',
      status: 'CLOSED',
    });
    await get(connected(child, foreign), 'owner')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          animal: { id: foreign, ownerName: 'Tutor de Pelos' },
        });
      });
    await get(connected(foreign, child), 'third')
      .query({ via: mother })
      .expect(200);
    f.animals[1].ownerId = 'other';
    for (const via of [undefined, mother])
      await get(connected(child, foreign), 'other')
        .query(via ? { via } : {})
        .expect(404);
    await get(endpoint(child, 'family-branches'), 'other')
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: FamilyBranch[] };
        expect(
          items[0].children.find(({ id }) => id === foreign),
        ).not.toHaveProperty('ownerName');
      });
  });

  it('returns the stored sex of registered relatives across tutors and read routes', async () => {
    restoreBranchList();
    Object.assign(f.animals[1], { ownerId: 'third', sex: 'MALE' });
    Object.assign(f.animals[2], { ownerId: 'other', sex: null });
    Object.assign(f.animals[3], { sex: 'Hembra' });
    const branchId = uuid(171);
    f.familyBranches.push({
      _id: branchId,
      id: branchId,
      revision: 1,
      root: { id: mother, type: 'REGISTERED', name: 'Madera' },
      partner: { id: grandchild, type: 'REGISTERED', name: 'Nogal' },
      children: [
        { id: child, type: 'REGISTERED', name: 'Pino', parentIds: [mother] },
        { id: foreign, type: 'REGISTERED', name: 'Cedro', parentIds: [mother] },
      ],
    });
    f.linkRows.push(
      registeredLink(
        { id: mother, sex: 'Hembra' },
        { id: child, sex: 'MALE' },
        'CHILD',
        at,
      ),
    );
    for (const [source, target, owner, sex] of [
      [mother, child, 'owner', 'MALE'],
      [child, mother, 'third', 'FEMALE'],
      [child, foreign, 'third', 'FEMALE'],
      [mother, grandchild, 'owner', null],
    ] as const) {
      await get(connected(source, target), owner)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({ animal: { id: target, sex } });
        });
    }
    await get(endpoint(mother, 'family-branches'))
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          items: [
            {
              root: { sex: 'FEMALE' },
              partner: { sex: null },
              children: [{ sex: 'MALE' }, { sex: 'FEMALE' }],
            },
          ],
        });
      });
    await get(endpoint(child), 'third')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          items: [{ relativeAnimalId: mother, animal: { sex: 'FEMALE' } }],
        });
      });
    await get(endpoint(child, 'registered-animals'), 'third')
      .query({ code: 'AR-F004' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id: foreign, sex: 'FEMALE' });
      });
    await get(endpoint(child, 'registered-animals'), 'third')
      .query({ q: 'AR-F003' })
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ items: [{ id: grandchild, sex: null }] });
      });
    await get(connected(child, foreign), 'owner').expect(403);
  });

  it('opens completed branches and keeps pending candidates and manual storage private', async () => {
    const root = { type: 'REGISTERED', id: mother, name: 'Madera' } as const;
    const partner = { type: 'REGISTERED', id: foreign, name: 'Cedro' } as const;
    const pendingPartner = {
      requestId: uuid(100),
      candidate: partner,
      expiresAt: at,
    };
    f.familyBranches.push({
      root,
      partner: null,
      pendingPartner,
      children: [],
    });
    await get(connected(mother, foreign))
      .query({ section: 'family-branches' })
      .expect(404);
    expect(f.branchList).not.toHaveBeenCalled();
    f.familyBranches[0].partner = partner;
    f.familyBranches[0].pendingPartner = undefined;
    f.branchList.mockResolvedValueOnce([
      { id: uuid(101), root, partner, children: [], revision: 1 },
      {
        id: uuid(102),
        root: partner,
        partner: null,
        children: [],
        revision: 3,
        pendingPartner: { ...pendingPartner, candidate: root },
      },
    ]);
    const familyResponse = await get(connected(mother, foreign))
      .query({ section: 'family-branches' })
      .expect(200);
    const family = familyResponse.body as ConnectedPage;
    expect(family.items).toEqual([
      { id: uuid(101), root, partner, children: [], revision: 1 },
      {
        id: uuid(102),
        root: partner,
        partner: null,
        children: [],
        revision: 3,
      },
    ]);
    expect(family.animal).toEqual({
      id: foreign,
      name: 'Cedro',
      code: 'AR-F004',
      ownerName: 'Lorena Villa',
      sex: 'MALE',
      birthDate: '2022-08-10',
      isAlive: true,
      deathDate: null,
    });
    f.manualList.mockResolvedValueOnce([
      {
        _id: uuid(103),
        anchorId: foreign,
        name: 'Una cría',
        relationship: 'CHILD',
        birthDate: '2026-11-26',
        photo: { revision: uuid(104), key: 'private' },
      },
    ]);
    const manualResponse = await get(connected(mother, foreign))
      .query({ section: 'manual-relatives' })
      .expect(200);
    expect((manualResponse.body as ConnectedPage).items).toEqual([
      {
        id: uuid(103),
        anchorId: foreign,
        name: 'Una cría',
        relationship: 'CHILD',
        birthDate: '2026-11-26',
      },
    ]);
  });

  it('lets Spot’s owner see Kiara’s other confirmed partner and their children from Spot’s tree', async () => {
    const spot = { id: mother, type: 'REGISTERED', name: 'Spot' } as const;
    const kiara = { id: foreign, type: 'REGISTERED', name: 'Kiara' } as const;
    const eithan = { id: child, type: 'REGISTERED', name: 'Eithan' } as const;
    const puppy = {
      id: grandchild,
      type: 'REGISTERED',
      name: 'Cachorro',
    } as const;
    Object.assign(f.animals[0], { name: spot.name });
    Object.assign(f.animals[1], { name: eithan.name, ownerId: 'third' });
    Object.assign(f.animals[2], { name: puppy.name, ownerId: 'third' });
    Object.assign(f.animals[3], { name: kiara.name });
    const first = {
      id: uuid(150),
      root: spot,
      partner: kiara,
      children: [],
      revision: 1,
    };
    const other = {
      id: uuid(151),
      root: kiara,
      partner: eithan,
      children: [puppy],
      revision: 2,
    };
    f.familyBranches.push(first, other);
    f.branchList.mockResolvedValueOnce([first, other]);
    const response = await get(connected(spot.id, kiara.id))
      .query({ section: 'family-branches' })
      .expect(200);
    expect(response.body).toMatchObject({
      rootAnimalId: spot.id,
      readOnly: true,
      items: [first, other],
    });
    expect(f.branchList).toHaveBeenCalledWith(kiara.id, 21, undefined, 'owner');
    await get(connected(spot.id, eithan.id)).expect(404);
    await get(connected(spot.id, eithan.id))
      .query({ via: kiara.id })
      .expect(200);
  });

  it('does not return the live page if a path edge or the root ownership is lost during the read', async () => {
    await link(mother, child, 'PARTNER').expect(201);
    f.manualList.mockImplementationOnce(() => {
      f.linkRows.splice(0);
      return Promise.resolve([]);
    });
    await get(connected(mother, child))
      .query({ section: 'manual-relatives' })
      .expect(404);

    await link(mother, child, 'PARTNER').expect(201);
    f.manualList.mockImplementationOnce(() => {
      f.animals[0].ownerId = 'other';
      return Promise.resolve([]);
    });
    await get(connected(mother, child))
      .query({ section: 'manual-relatives' })
      .expect(403);
  });
});
