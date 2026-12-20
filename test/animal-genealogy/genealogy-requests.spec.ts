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
import { GenealogyRequestsController } from '../../src/app/animal-genealogy/genealogy-requests.controller';
import {
  FamilyChildRequestsController,
  FamilyPartnerRequestsController,
} from '../../src/app/animal-genealogy/animal-family-branches.controller';
import { JwtAuthGuard } from '../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../src/app/shared/filters/http-exception.filter';
import { GenealogyRequests } from '../../src/context/animal-genealogy/application/genealogy-requests';
import {
  GENEALOGY_REQUESTS,
  genealogyRequestState,
  replacementChildRequestId,
  type GenealogyRequest,
} from '../../src/context/animal-genealogy/domain/genealogy-request';
import { MongoGenealogyRequests } from '../../src/context/animal-genealogy/infrastructure/mongo-genealogy-requests';
import type { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import type { MongoFamilyBranches } from '../../src/context/animal-genealogy/infrastructure/mongo-family-branches';
import {
  openPartnerSlot,
  type FamilyBranch,
  type FamilyParentProcess,
  type PendingFamilyPartner,
} from '../../src/context/animal-genealogy/domain/family-branch';
import type { RegisteredGenealogyLink } from '../../src/context/animal-genealogy/domain/registered-genealogy';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';

const uuid = (value: number) =>
  `df2300cc-c793-472e-b228-${String(value).padStart(12, '0')}`;
const [source, target, another, branchId] = [
  uuid(1),
  uuid(2),
  uuid(3),
  uuid(4),
];
const endpoint = '/animal-genealogy/requests';
const openBranchId = uuid(5);
const actor = 'sender';
const recipient = 'recipient';
type Row = Record<string, unknown>;
type Sort = Record<string, number>;

function readPath(row: Row, path: string) {
  return path.split('.').reduce<unknown>((value, part) => {
    if (Array.isArray(value)) return (value as Row[]).map((item) => item[part]);
    return value && typeof value === 'object'
      ? (value as Row)[part]
      : undefined;
  }, row);
}

function matches(row: Row, filter: Row): boolean {
  return Object.entries(filter).every(([key, value]) => {
    if (key === '$or')
      return (value as Row[]).some((clause) => matches(row, clause));
    if (key === '$and')
      return (value as Row[]).every((clause) => matches(row, clause));
    const actual = readPath(row, key);
    if (!value || typeof value !== 'object')
      return Array.isArray(actual) ? actual.includes(value) : actual === value;
    const op = value as {
      $exists?: boolean;
      $in?: unknown[];
      $lt?: string;
      $lte?: string;
      $gt?: string;
    };
    if (op.$exists !== undefined) return (actual !== undefined) === op.$exists;
    if (op.$in) return op.$in.includes(actual);
    if (typeof actual !== 'string') return false;
    if (op.$lt) return actual < op.$lt;
    if (op.$gt) return actual > op.$gt;
    if (op.$lte) return actual <= op.$lte;
    return false;
  });
}

function collection(rows: Row[]) {
  const change = (
    row: Row,
    mutation: { $set?: Row; $unset?: Row; $inc?: Record<string, number> },
  ) => {
    for (const [key, value] of Object.entries(mutation.$set ?? {})) {
      const keys = key.split('.');
      const field = keys.pop()!;
      const parent = keys.reduce((current, part) => current[part] as Row, row);
      parent[field] = structuredClone(value);
    }
    for (const key of Object.keys(mutation.$unset ?? {})) delete row[key];
    for (const [key, step] of Object.entries(mutation.$inc ?? {}))
      row[key] = Number(row[key] ?? 0) + step;
  };
  const select = (filter: Row) => rows.filter((row) => matches(row, filter));
  return {
    findOne: (filter: Row) =>
      Promise.resolve(structuredClone(select(filter)[0] ?? null)),
    find: (filter: Row) => ({
      toArray: () => Promise.resolve(structuredClone(select(filter))),
      sort: (sort: Sort) => {
        const page = select(filter).sort((a, b) => {
          for (const [field, direction] of Object.entries(sort)) {
            const order = String(a[field]).localeCompare(String(b[field]));
            if (order) return order * direction;
          }
          return 0;
        });
        return {
          toArray: () => Promise.resolve(structuredClone(page)),
          limit: (limit: number) => ({
            toArray: () =>
              Promise.resolve(structuredClone(page.slice(0, limit))),
          }),
        };
      },
    }),
    insertOne: (row: Row) => Promise.resolve(rows.push(structuredClone(row))),
    insertMany: (batch: Row[]) =>
      Promise.resolve(rows.push(...structuredClone(batch))),
    updateOne: jest.fn(
      (filter: Row, mutation: Parameters<typeof change>[1]) => {
        const row = select(filter)[0];
        if (row) change(row, mutation);
        return Promise.resolve({ modifiedCount: row ? 1 : 0 });
      },
    ),
    updateMany: (filter: Row, mutation: Parameters<typeof change>[1]) => {
      const page = select(filter);
      page.forEach((row) => change(row, mutation));
      return Promise.resolve({ modifiedCount: page.length });
    },
  };
}

function fixture() {
  const rows: Row[] = [];
  const notices: Row[] = [];
  const outbox: Row[] = [];
  const controls = [
    {
      animalId: source,
      ownerId: actor,
      ownershipVersion: 1,
      transferLock: undefined as unknown,
    },
    {
      animalId: target,
      ownerId: recipient,
      ownershipVersion: 1,
      transferLock: undefined as unknown,
    },
    {
      animalId: another,
      ownerId: recipient,
      ownershipVersion: 1,
      transferLock: undefined as unknown,
    },
  ];
  const animals = controls.map((row, index) => ({
    id: row.animalId,
    ownerId: row.ownerId,
    name: ['Madera', 'Nogal', 'Cedro'][index],
    code: `AR-F00${index + 1}`,
    sex: ['Hembra', 'Macho', 'Macho'][index],
    species: 'CAT',
  }));
  const requestRows = collection(rows);
  const ownerRows = collection(controls);
  const animalRows = collection(animals);
  const users = [
    { id: actor, name: '  Lorena Villa  ' },
    { id: recipient, name: '  María Ruiz  ' },
  ];
  const indexes: Row[] = [];
  const session = { inTransaction: () => true } as ClientSession;
  const connection = {
    transaction: (work: (session: ClientSession) => Promise<unknown>) =>
      work(session),
    db: {
      listCollections: () => ({
        toArray: () =>
          Promise.resolve([
            { name: 'animal_genealogy_requests', type: 'collection' },
            { name: 'notifications', type: 'collection' },
            { name: 'notification_outbox', type: 'collection' },
          ]),
      }),
      collection: (name: string) => {
        if (name === 'animal_ownership_controls') return ownerRows;
        if (name === 'animals') return animalRows;
        if (name === 'users') return collection(users);
        return {
          ...(name === 'notifications'
            ? collection(notices)
            : name === 'notification_outbox'
              ? collection(outbox)
              : requestRows),
          listIndexes: () => ({ toArray: () => Promise.resolve(indexes) }),
          createIndex: (key: Row, options: Row) =>
            Promise.resolve(indexes.push({ key, ...options })),
        };
      },
    },
  } as unknown as Connection;
  const saveLink = jest.fn((link: RegisteredGenealogyLink) =>
    Promise.resolve({ link, created: true }),
  );
  const hasLink = jest.fn().mockResolvedValue(false);
  const confirmedParentIds = jest.fn().mockResolvedValue([]);
  const graph = {
    hasLink,
    saveLinkInTransaction: saveLink,
    confirmedParentIds,
    lockTopology: jest.fn().mockResolvedValue(undefined),
  } as unknown as MongoRegisteredGenealogy;
  const branchRows = new Map<string, FamilyBranch>([
    [
      branchId,
      {
        id: branchId,
        root: { id: source, type: 'REGISTERED', name: 'Madera' },
        partner: { id: target, type: 'REGISTERED', name: 'Nogal' },
        children: [],
        revision: 1,
      },
    ],
  ]);
  const appendApprovedChild = jest.fn(
    async (_previous: FamilyBranch | null, branch: FamilyBranch) => {
      await Promise.resolve(branchRows.set(branch.id, branch));
    },
  );
  const reservePartner = jest.fn(
    (branch: FamilyBranch, pendingPartner: PendingFamilyPartner) => {
      branchRows.set(branch.id, {
        ...branch,
        pendingPartner,
        revision: branch.revision + 1,
      });
      return Promise.resolve();
    },
  );
  const releasePartner = jest.fn((id: string, requestId: string) => {
    const current = branchRows.get(id);
    if (current?.pendingPartner?.requestId === requestId) {
      const branch = { ...current, revision: current.revision + 1 };
      delete branch.pendingPartner;
      branchRows.set(id, branch);
    }
    return Promise.resolve();
  });
  const confirmPartner = jest.fn(
    (_previous: FamilyBranch, branch: FamilyBranch) => {
      branchRows.set(branch.id, branch);
      return Promise.resolve();
    },
  );
  const confirmReplacementChild = jest.fn(
    (_previous: FamilyBranch, branch: FamilyBranch) => {
      branchRows.set(branch.id, branch);
      return Promise.resolve();
    },
  );
  const branches = {
    apply: async (
      change: Parameters<MongoFamilyBranches['apply']>[0],
      hooks?: Parameters<MongoFamilyBranches['apply']>[1],
    ) => {
      await hooks?.beforeWrite?.(session);
      branchRows.set(change.branch.id, change.branch);
      await hooks?.afterWrite?.(session);
      return { branch: branchRows.get(change.branch.id)!, created: true };
    },
    findInTransaction: (id: string) => {
      const branch = branchRows.get(id);
      return Promise.resolve(
        branch?.partnershipEnded ? openPartnerSlot(branch) : (branch ?? null),
      );
    },
    appendApprovedChild,
    reservePartner,
    releasePartner,
    updatePartnerProcess: jest.fn(
      (id: string, process: FamilyParentProcess) => {
        const current = branchRows.get(id)!;
        current.pendingPartner!.process = structuredClone(process);
        return Promise.resolve();
      },
    ),
    confirmPartner,
    confirmReplacementChild,
    fenceChildProposal: () => Promise.resolve(),
  } as unknown as MongoFamilyBranches;
  const store = new MongoGenealogyRequests(connection, graph, branches);
  const stored = (id: string) =>
    rows.find((row) => row._id === id) as unknown as GenealogyRequest;
  return {
    users,
    store,
    controls,
    animals,
    rows,
    notices,
    outbox,
    stored,
    saveLink,
    hasLink,
    branchRows,
    appendApprovedChild,
    reservePartner,
    releasePartner,
    confirmPartner,
    confirmReplacementChild,
    confirmedParentIds,
    indexes,
    ownerRows,
    session,
    connection,
  };
}

describe('Genealogy requests over HTTP with the application Mongo adapter', () => {
  let app: INestApplication<Server>;
  let f: ReturnType<typeof fixture>;
  beforeEach(async () => {
    f = fixture();
    const module = await Test.createTestingModule({
      controllers: [
        GenealogyRequestsController,
        FamilyChildRequestsController,
        FamilyPartnerRequestsController,
      ],
      providers: [
        GenealogyRequests,
        { provide: GENEALOGY_REQUESTS, useValue: f.store },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user: { id: string };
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
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });

  const send = (
    key: number,
    relativeAnimalId = target,
    owner = actor,
    relationship = 'CHILD',
  ) =>
    request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', `Bearer ${owner}`)
      .set('Idempotency-Key', uuid(key))
      .send({ animalId: source, relativeAnimalId, relationship });
  const get = (owner: string, id?: string) =>
    request(app.getHttpServer())
      .get(id ? `${endpoint}/${id}` : endpoint)
      .set('Authorization', `Bearer ${owner}`);
  const decide = (id: string, owner: string, decision: string) =>
    request(app.getHttpServer())
      .post(`${endpoint}/${id}/decision`)
      .set('Authorization', `Bearer ${owner}`)
      .send({ decision });
  const cancel = (id: string, owner: string) =>
    request(app.getHttpServer())
      .post(`${endpoint}/${id}/cancel`)
      .set('Authorization', `Bearer ${owner}`);
  const idOf = (response: request.Response) =>
    (response.body as { id: string }).id;

  it('rejects an incompatible request before creating it or notifying the recipient', async () => {
    f.animals[1].species = 'DOG';
    await send(102)
      .expect(409)
      .expect(({ body }) => {
        expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_MISMATCH' });
      });
    expect(f.rows).toHaveLength(0);
    expect(f.notices).toHaveLength(0);
  });

  it('revalidates the species at acceptance and keeps the request pending on mismatch', async () => {
    const id = idOf(await send(103).expect(201));
    f.animals[1].species = 'DOG';
    await decide(id, recipient, 'ACCEPT')
      .expect(409)
      .expect(({ body }) => {
        expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_MISMATCH' });
      });
    await get(recipient, id)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id, status: 'PENDING' });
      });
    expect(f.saveLink).not.toHaveBeenCalled();
    expect(f.notices).toHaveLength(1);
    await decide(id, recipient, 'REJECT').expect(200);
  });

  function openBranch(id = openBranchId, includeRegisteredChild = true) {
    if (includeRegisteredChild) {
      f.controls[2].ownerId = actor;
      f.animals[2].ownerId = actor;
    }
    const branch: FamilyBranch = {
      id,
      root: { id: source, type: 'REGISTERED', name: 'Madera' },
      partner: null,
      revision: 1,
      children: [
        { id: uuid(8), type: 'MANUAL', name: 'Lilo' },
        ...(includeRegisteredChild
          ? [{ id: another, type: 'REGISTERED' as const, name: 'Cedro' }]
          : []),
      ],
    };
    f.branchRows.set(id, branch);
    return branch;
  }

  const askForPartner = (
    key: number,
    branch = openBranchId,
    inviteChildrenSeparately?: boolean,
    childAnimalId?: string,
  ) =>
    request(app.getHttpServer())
      .post(
        '/animals/' +
          source +
          '/genealogy/family-branches/' +
          branch +
          '/partner-requests',
      )
      .set('Authorization', 'Bearer ' + actor)
      .set('Idempotency-Key', uuid(key))
      .send({
        candidateAnimalId: target,
        inviteChildrenSeparately,
        childAnimalId,
      });

  it('reserves only the selected branch, sends one notice and confirms its children on approval', async () => {
    const chosen = openBranch();
    chosen.children.shift();
    f.confirmedParentIds.mockResolvedValue([source]);
    const other = openBranch(uuid(6), false);
    const pending = await askForPartner(
      23,
      chosen.id,
      undefined,
      another,
    ).expect(201);
    const id = idOf(pending);
    expect(pending.body).toMatchObject({
      status: 'PENDING',
      familyPartner: { familyBranchId: chosen.id, children: chosen.children },
    });
    expect(f.branchRows.get(chosen.id)).toMatchObject({
      partner: null,
      pendingPartner: { requestId: id, candidate: { id: target } },
    });
    expect(f.branchRows.get(other.id)).toEqual(other);
    expect(f.notices[0]).toMatchObject({
      userId: recipient,
      genealogyRequestId: id,
      title: 'Solicitud para completar una rama familiar',
    });
    await askForPartner(23, chosen.id, undefined, another).expect(
      200,
      pending.body,
    );
    await askForPartner(24, chosen.id, undefined, another).expect(409);
    expect(f.outbox).toHaveLength(1);
    expect(f.confirmPartner).not.toHaveBeenCalled();
    await decide(id, actor, 'ACCEPT').expect(403);
    const accepted = await decide(id, recipient, 'ACCEPT').expect(200);
    await decide(id, recipient, 'ACCEPT').expect(200, accepted.body);
    expect(f.confirmPartner).toHaveBeenCalledTimes(1);
    expect(f.confirmPartner).toHaveBeenCalledWith(
      expect.objectContaining({ id: chosen.id }),
      expect.objectContaining({
        id: chosen.id,
        children: chosen.children.map((child) => ({
          ...child,
          parentIds: [source, target],
        })),
      }),
      [expect.objectContaining({ leftId: target, rightId: another })],
      f.session,
    );
    expect(f.branchRows.get(chosen.id)?.partner).toMatchObject({ id: target });
    expect(f.branchRows.get(chosen.id)?.pendingPartner).toBeUndefined();
    expect(f.branchRows.get(other.id)).toEqual(other);
  });

  it.each([2, 5])(
    'includes all %i eligible children and waits for every decision',
    async (count) => {
      const branch = openBranch(openBranchId, false);
      const childIds = Array.from({ length: count }, (_, i) => uuid(100 + i));
      const tutorFor = (i: number) =>
        i < 3 ? 'siblings-tutor' : `child-tutor-${i}`;
      for (const [i, id] of childIds.entries()) {
        const ownerId = tutorFor(i);
        f.controls.push({
          animalId: id,
          ownerId,
          ownershipVersion: 1,
          transferLock: undefined,
        });
        f.animals.push({
          id,
          ownerId,
          name: `Cría ${i}`,
          code: `AR-TEST${i}`,
          sex: 'Macho',
          species: 'CAT',
        });
      }
      branch.children = childIds.map((id, i) => ({
        id,
        type: 'REGISTERED',
        name: `Cría ${i}`,
        parentIds: [source],
      }));
      const alreadyConfirmed = {
        id: uuid(119),
        type: 'MANUAL' as const,
        name: 'Otra cría',
        parentIds: [source, uuid(118)],
      };
      branch.children.push(alreadyConfirmed);
      f.confirmedParentIds.mockResolvedValue([source]);
      const fromChild = count === 5;
      const initiator = fromChild ? childIds[4] : source;
      const sender = fromChild ? tutorFor(4) : actor;
      const ask = () =>
        request(app.getHttpServer())
          .post(
            `/animals/${initiator}/genealogy/family-branches/${branch.id}/partner-requests`,
          )
          .set('Authorization', `Bearer ${sender}`)
          .set('Idempotency-Key', uuid(120))
          .send({
            candidateAnimalId: target,
            ...(fromChild && { childAnimalId: initiator }),
          });
      const created = await ask().expect(201);
      const processId = idOf(created);
      const process = f.stored(processId).familyPartner!.process!;
      expect(process.children.map(({ childId }) => childId)).toEqual(childIds);
      await ask().expect(200, created.body);
      await get(tutorFor(0), processId).expect(200);
      await decide(processId, recipient, 'ACCEPT').expect(403);
      expect(
        f.notices.filter((notice) => notice.userId === tutorFor(0)),
      ).toHaveLength(Math.min(count, 3));
      const lastChild = f.animals.find(({ id }) => id === childIds.at(-1))!;
      lastChild.species = 'DOG';
      const branchBefore = structuredClone(f.branchRows.get(branch.id));
      const requestBefore = structuredClone(
        f.stored(process.children[0].requestId),
      );
      await decide(process.children[0].requestId, recipient, 'ACCEPT')
        .expect(409)
        .expect(({ body }) => {
          expect(body).toMatchObject({ message: 'GENEALOGY_SPECIES_MISMATCH' });
        });
      expect(f.branchRows.get(branch.id)).toEqual(branchBefore);
      expect(f.stored(process.children[0].requestId)).toEqual(requestBefore);
      expect(f.confirmPartner).not.toHaveBeenCalled();
      lastChild.species = 'CAT';
      for (const [index, entry] of process.children.entries()) {
        for (const owner of [actor, recipient, tutorFor(index)].filter(
          (candidate) => candidate !== sender,
        )) {
          expect(
            f.branchRows
              .get(branch.id)
              ?.children.filter(({ id }) => childIds.includes(id))
              .every(({ parentIds }) => parentIds?.length === 1),
          ).toBe(true);
          await decide(entry.requestId, owner, 'ACCEPT').expect(200);
        }
        if (index < count - 1) {
          expect(
            f.stored(processId).familyPartner?.process?.children[index].status,
          ).toBe('READY');
          expect(
            f.branchRows.get(branch.id)?.pendingPartner?.process?.status,
          ).toBe('PENDING');
          expect(f.confirmPartner).not.toHaveBeenCalled();
        }
      }
      expect(f.confirmPartner).toHaveBeenCalledTimes(1);
      expect(
        f.branchRows.get(branch.id)?.children.map(({ parentIds }) => parentIds),
      ).toEqual([
        ...childIds.map(() => [source, target]),
        alreadyConfirmed.parentIds,
      ]);
      await ask().expect(200, created.body);
      await get(sender, processId)
        .expect(200)
        .expect(({ body }) =>
          expect(body).toMatchObject({
            status: 'ACCEPTED',
            familyPartner: { process: { status: 'ACCEPTED' } },
          }),
        );
    },
  );

  it.each(['REGISTERED', 'MANUAL'] as const)(
    'requests consent from the existing child’s tutor after completing a %s parent',
    async (type) => {
      const previous = openBranch();
      f.animals[2].ownerId = f.controls[2].ownerId = recipient;
      f.animals[1].ownerId = f.controls[1].ownerId = actor;
      const partnerId = type === 'REGISTERED' ? target : uuid(36);
      const operationId = uuid(35);
      const branch = {
        ...previous,
        revision: 2,
        partner: { id: partnerId, type, name: 'Athena' },
        partnerEpoch: operationId,
        children: previous.children.map((child) => ({
          ...child,
          parentIds: child.id === another ? [source] : [source, partnerId],
        })),
      };
      await f.store.applyCompletion(
        actor,
        {
          operationId,
          branch,
          previous,
          fingerprint: 'completion',
          registeredLinks: [],
        },
        [another],
      );
      const requestId = replacementChildRequestId(operationId, another);
      expect(f.stored(requestId)).toMatchObject({
        status: 'PENDING',
        recipientId: recipient,
        familyChild: {
          branchId: branch.id,
          linkExistingChild: true,
          partner: { id: partnerId },
          member: { id: another },
        },
      });
      expect(f.outbox).toHaveLength(1);
      expect(f.branchRows.get(branch.id)?.children[1].parentIds).toEqual([
        source,
      ]);
      await decide(requestId, recipient, 'ACCEPT').expect(200);
      await decide(requestId, recipient, 'ACCEPT').expect(200);
      expect(f.confirmReplacementChild).toHaveBeenCalledTimes(1);
      expect(f.confirmReplacementChild.mock.calls[0][0]).toMatchObject({
        id: branch.id,
      });
      expect(f.branchRows.get(branch.id)?.children[1].parentIds).toEqual([
        source,
        partnerId,
      ]);
      expect(f.branchRows.get(branch.id)?.children[0].parentIds).toEqual([
        source,
        partnerId,
      ]);
    },
  );

  it('requests only the missing confirmation for an older manual child and reuses the operation', async () => {
    const branch = openBranch(openBranchId, false);
    branch.partner = { id: target, name: 'Athena', type: 'REGISTERED' };
    const [child] = branch.children;
    child.parentIds = [source];
    const key = uuid(37);
    await f.store.repairManualChild(actor, source, branch.id, child.id, key);
    await f.store.repairManualChild(actor, source, branch.id, child.id, key);
    expect(f.outbox).toHaveLength(1);
    expect(f.branchRows.get(branch.id)?.children[0].parentIds).toEqual([
      source,
    ]);
    await decide(key, recipient, 'ACCEPT').expect(200);
    expect(f.branchRows.get(branch.id)?.children[0].parentIds).toEqual([
      source,
      target,
    ]);
    await f.store.repairManualChild(
      actor,
      source,
      branch.id,
      child.id,
      uuid(38),
    );
    expect(f.confirmReplacementChild).toHaveBeenCalledTimes(1);
  });

  it('sends one invitation per child after approving the replacement and applies each decision independently', async () => {
    const chosen = openBranch();
    chosen.children.push({ id: uuid(9), type: 'MANUAL', name: 'Mía' });
    const pending = await askForPartner(23, chosen.id, true).expect(201);
    const id = idOf(pending);
    await askForPartner(23, chosen.id, false).expect(409);
    expect(f.outbox).toHaveLength(1);

    const accepted = await decide(id, recipient, 'ACCEPT').expect(200);
    const { familyPartner } = accepted.body as {
      familyPartner: {
        inviteChildrenSeparately: boolean;
        childRequestIds: string[];
      };
    };
    const memberIds = chosen.children.map(({ id }) => id);
    const [manualId, registeredId, rejectedId] = familyPartner.childRequestIds;
    expect(familyPartner.inviteChildrenSeparately).toBe(true);
    expect(new Set(familyPartner.childRequestIds).size).toBe(3);
    expect(f.outbox).toHaveLength(5);
    expect(f.notices.filter(({ userId }) => userId === recipient)).toHaveLength(
      5,
    );
    expect(f.confirmPartner).toHaveBeenCalledWith(
      expect.objectContaining({ id: chosen.id }),
      expect.objectContaining({ id: chosen.id, confirmedPartnerRequestId: id }),
      [],
      f.session,
    );
    for (const [index, requestId] of familyPartner.childRequestIds.entries()) {
      await get(recipient, requestId)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            status: 'PENDING',
            familyChild: {
              partnerRequestId: id,
              child: { id: memberIds[index] },
            },
          });
        });
    }
    expect(
      f.branchRows.get(chosen.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([[source], [source], [source]]);
    await decide(id, recipient, 'ACCEPT').expect(200, accepted.body);
    expect(f.outbox).toHaveLength(5);

    await decide(registeredId, actor, 'ACCEPT').expect(403);
    await decide(registeredId, recipient, 'ACCEPT').expect(200);
    expect(f.confirmReplacementChild).toHaveBeenLastCalledWith(
      expect.objectContaining({ id: chosen.id }),
      expect.objectContaining({ id: chosen.id }),
      expect.objectContaining({ id: another }),
      [expect.objectContaining({ leftId: target, rightId: another })],
      f.session,
    );
    await decide(rejectedId, recipient, 'REJECT').expect(200);
    expect(
      f.branchRows.get(chosen.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([[source], [source, target], [source]]);
    await decide(manualId, recipient, 'ACCEPT').expect(200);
    await decide(manualId, recipient, 'ACCEPT').expect(200);
    expect(f.confirmReplacementChild).toHaveBeenCalledTimes(2);
    expect(f.branchRows.get(chosen.id)?.children.map(({ id }) => id)).toEqual(
      memberIds,
    );
    expect(
      f.branchRows.get(chosen.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([[source, target], [source, target], [source]]);
    expect(f.appendApprovedChild).not.toHaveBeenCalled();
  });

  it('invalidates only the invitation for a registered child that was transferred', async () => {
    const chosen = openBranch();
    const id = idOf(await askForPartner(23, chosen.id, true).expect(201));
    const accepted = await decide(id, recipient, 'ACCEPT').expect(200);
    const { familyPartner } = accepted.body as {
      familyPartner: { childRequestIds: string[] };
    };
    const [manualId, registeredId] = familyPartner.childRequestIds;
    f.controls[2].ownershipVersion++;
    await f.store.closeForOwnershipChange(
      another,
      new Date().toISOString(),
      f.session,
      f.connection,
    );
    await decide(registeredId, recipient, 'ACCEPT').expect(409);
    await decide(manualId, recipient, 'ACCEPT').expect(200);
    expect(
      f.branchRows.get(chosen.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([[source, target], [source]]);
    expect(f.stored(id).status).toBe('ACCEPTED');
  });

  it('keeps the replacement pending when a child already has a pending request for the same parent', async () => {
    const chosen = openBranch();
    const existing = await request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', 'Bearer ' + actor)
      .set('Idempotency-Key', uuid(24))
      .send({
        animalId: another,
        relativeAnimalId: target,
        relationship: 'PARENT',
      })
      .expect(201);
    const id = idOf(await askForPartner(23, chosen.id, true).expect(201));
    await decide(id, recipient, 'ACCEPT').expect(409);
    expect(f.confirmPartner).not.toHaveBeenCalled();
    expect(f.outbox).toHaveLength(2);
    expect(f.branchRows.get(chosen.id)?.pendingPartner?.requestId).toBe(id);
    await cancel(idOf(existing), actor).expect(200);
    await decide(id, recipient, 'ACCEPT').expect(200);
    expect(f.confirmPartner).toHaveBeenCalledTimes(1);
    expect(f.outbox).toHaveLength(5);
  });

  it('reopens the slot on rejection, cancellation and expiration without dropping children', async () => {
    const chosen = openBranch();
    f.confirmedParentIds.mockResolvedValue([source]);
    const assertOpen = () => {
      const current = f.branchRows.get(chosen.id);
      expect(current).toMatchObject({
        partner: null,
        children: chosen.children,
      });
      expect(current?.pendingPartner).toBeUndefined();
    };
    const rejected = idOf(await askForPartner(23).expect(201));
    const rejectedChildren =
      f.stored(rejected).familyPartner!.process!.children;
    await decide(rejectedChildren[0].requestId, recipient, 'ACCEPT').expect(
      200,
    );
    await decide(rejectedChildren[1].requestId, recipient, 'REJECT').expect(
      200,
    );
    expect(f.stored(rejected).familyPartner?.process).toMatchObject({
      status: 'REJECTED',
      children: [{ status: 'CANCELLED' }, { status: 'REJECTED' }],
    });
    assertOpen();
    const cancelled = idOf(await askForPartner(24).expect(201));
    await cancel(cancelled, actor).expect(200);
    assertOpen();
    const expired = idOf(await askForPartner(25).expect(201));
    f.stored(expired).expiresAt = '2000-01-01T00:00:00.000Z';
    await f.store.expireBatch(20);
    expect(f.stored(expired).status).toBe('EXPIRED');
    assertOpen();
    expect(f.confirmPartner).not.toHaveBeenCalled();
  });

  it('reopens a reserved slot when a registered child is transferred', async () => {
    const chosen = openBranch();
    f.confirmedParentIds.mockResolvedValue([source]);
    const id = idOf(await askForPartner(23).expect(201));
    f.controls[2].ownershipVersion++;
    await f.store.closeForOwnershipChange(
      another,
      new Date().toISOString(),
      f.session,
      f.connection,
    );
    expect(f.stored(id)).toMatchObject({
      status: 'CANCELLED',
      closureReason: 'OWNER_CHANGED',
    });
    const process = f.stored(id).familyPartner!.process!;
    for (const child of process.children) {
      expect(f.stored(child.requestId)).toMatchObject({
        status: 'CANCELLED',
        closureReason: 'OWNER_CHANGED',
      });
      await decide(child.requestId, recipient, 'ACCEPT').expect(409);
    }
    expect(f.branchRows.get(chosen.id)?.pendingPartner).toBeUndefined();
    expect(f.branchRows.get(chosen.id)?.children).toEqual(chosen.children);
    expect(f.confirmPartner).not.toHaveBeenCalled();
  });

  const askForChild = (key: number, animal = source, account = actor) =>
    request(app.getHttpServer())
      .post('/animals/' + animal + '/genealogy/family-child-requests')
      .set('Authorization', 'Bearer ' + account)
      .set('Idempotency-Key', uuid(key));

  it('keeps the first two external children and their pending requests in the same open branch', async () => {
    const firstInput = { child: { type: 'REGISTERED', animalId: another } };
    const first = await askForChild(31).send(firstInput).expect(201);
    const branch = f.stored(idOf(first)).familyChild!.branchId;
    expect(f.branchRows.get(branch)).toMatchObject({
      partner: null,
      children: [],
    });
    await get(actor)
      .query({
        familyBranchId: branch,
        status: 'PENDING',
        direction: 'OUTGOING',
      })
      .expect(200, { items: [first.body] });
    await get('outsider')
      .query({ familyBranchId: branch, status: 'PENDING' })
      .expect(200, { items: [] });
    await decide(idOf(first), recipient, 'ACCEPT').expect(200);
    await askForChild(31).send(firstInput).expect(200, first.body);
    const second = await askForChild(32)
      .send({
        familyBranchId: branch,
        child: { type: 'REGISTERED', animalId: target },
      })
      .expect(201);
    await decide(idOf(second), recipient, 'ACCEPT').expect(200);
    expect(f.branchRows.get(branch)).toMatchObject({
      partner: null,
      children: [{ id: another }, { id: target }],
    });
    expect(f.appendApprovedChild.mock.calls.map(([, { id }]) => id)).toEqual([
      branch,
      branch,
      branch,
    ]);
    await get(actor)
      .query({
        familyBranchId: branch,
        status: 'PENDING',
        direction: 'OUTGOING',
      })
      .expect(200, { items: [] });
  });

  it('associates a confirmed individual child with no extra link or approval', async () => {
    const chosen = openBranch(openBranchId, false);
    f.confirmedParentIds.mockResolvedValue([source, target]);
    const input = {
      familyBranchId: chosen.id,
      child: { type: 'REGISTERED', animalId: another },
      associateConfirmed: true,
    };
    const attached = await askForChild(32).send(input).expect(201);
    expect(attached.body).toMatchObject({
      status: 'ACCEPTED',
      familyChild: { familyBranchId: chosen.id, child: { id: another } },
    });
    await askForChild(32).send(input).expect(200, attached.body);
    expect(f.branchRows.get(chosen.id)?.children).toEqual([
      ...chosen.children,
      expect.objectContaining({ id: another, parentIds: [source, target] }),
    ]);
    expect(f.outbox).toHaveLength(0);
    expect(f.saveLink).not.toHaveBeenCalled();
  });

  it('asks only the external child tutor when the selected branch has a manual partner', async () => {
    const chosen = openBranch(openBranchId, false);
    chosen.partner = { id: uuid(6), type: 'MANUAL', name: 'Luna' };
    const pending = await askForChild(32)
      .send({
        familyBranchId: chosen.id,
        child: { type: 'REGISTERED', animalId: another },
      })
      .expect(201);
    expect(f.outbox).toHaveLength(1);
    expect(f.notices[0].userId).toBe(recipient);
    expect(f.notices[0].text).toContain('Madera y Luna');
    await decide(idOf(pending), recipient, 'ACCEPT').expect(200);
    expect(f.branchRows.get(chosen.id)).toMatchObject({
      partner: chosen.partner,
      children: [...chosen.children, { id: another }],
    });
  });

  it('reserves a replacement separately and requires the external child tutor for new parentage', async () => {
    const branch = openBranch();
    f.controls[2].ownerId = f.animals[2].ownerId = 'child-tutor';
    branch.children[0].parentIds = [source, uuid(9)];
    const pending = await askForPartner(31, branch.id, true).expect(201);
    expect(pending.body).toMatchObject({
      familyPartner: {
        inviteChildrenSeparately: true,
        children: [{ id: another }],
      },
    });
    const accepted = await decide(idOf(pending), recipient, 'ACCEPT').expect(
      200,
    );
    const { familyPartner } = accepted.body as {
      familyPartner: { childRequestIds: string[] };
    };
    const [childRequest] = familyPartner.childRequestIds;
    expect(
      f.branchRows.get(branch.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([[source, uuid(9)], [source]]);
    await decide(childRequest, recipient, 'ACCEPT')
      .expect(200)
      .expect(({ body }: request.Response) => {
        expect(body).toMatchObject({
          status: 'PENDING',
          familyChild: { approvals: { required: 2, accepted: 1 } },
        });
      });
    await decide(childRequest, 'child-tutor', 'ACCEPT').expect(200);
    expect(
      f.branchRows.get(branch.id)?.children.map(({ parentIds }) => parentIds),
    ).toEqual([
      [source, uuid(9)],
      [source, target],
    ]);
    await askForPartner(31, branch.id, true).expect(200, pending.body);
  });

  it('notifies the other tutor and only confirms a registered child when that tutor accepts', async () => {
    f.controls[2].ownerId = actor;
    f.animals[2].ownerId = actor;
    const input = {
      familyBranchId: branchId,
      child: { type: 'REGISTERED', animalId: another },
    };
    const pending = await askForChild(21).send(input).expect(201);
    const id = idOf(pending);
    expect(pending.body).toMatchObject({
      status: 'PENDING',
      familyChild: {
        familyBranchId: branchId,
        child: { id: another, type: 'REGISTERED' },
      },
    });
    expect(f.notices).toEqual([
      expect.objectContaining({
        userId: recipient,
        animalId: target,
        genealogyRequestId: id,
        type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
        text: '¿Confirmas que Cedro es cría de Madera y Nogal?',
      }),
    ]);
    expect(f.outbox).toHaveLength(1);
    await askForChild(21).send(input).expect(200, pending.body);
    await askForChild(22).send(input).expect(409);
    expect(f.appendApprovedChild).not.toHaveBeenCalled();
    expect(f.branchRows.get(branchId)?.children).toHaveLength(0);
    await decide(id, actor, 'ACCEPT').expect(403);
    const accepted = await decide(id, recipient, 'ACCEPT').expect(200);
    expect(accepted.body).toMatchObject({ status: 'ACCEPTED' });
    expect(f.appendApprovedChild).toHaveBeenCalledTimes(1);
    expect(f.appendApprovedChild).toHaveBeenCalledWith(
      expect.objectContaining({ id: branchId, revision: 1 }),
      expect.objectContaining({ id: branchId, revision: 2 }),
      undefined,
      [
        expect.objectContaining({ leftId: source, rightId: another }),
        expect.objectContaining({ leftId: target, rightId: another }),
      ],
      f.session,
    );
    expect(f.branchRows.get(branchId)?.children).toHaveLength(1);
    await decide(id, recipient, 'ACCEPT').expect(200, accepted.body);
    expect(f.appendApprovedChild).toHaveBeenCalledTimes(1);
    expect(f.outbox).toHaveLength(2);
    expect(f.notices).toHaveLength(3);
  });

  it.each(['ACCEPT', 'REJECT'])(
    'requires both external tutors and honors the child tutor decision %s',
    async (childDecision) => {
      const childTutor = 'child-tutor';
      f.users.push({ id: childTutor, name: 'Camila Ríos' });
      f.controls[2].ownerId = childTutor;
      f.animals[2].ownerId = childTutor;
      const input = {
        familyBranchId: branchId,
        child: { type: 'REGISTERED', animalId: another },
      };
      const pending = await askForChild(21).send(input).expect(201);
      const id = idOf(pending);
      expect(f.outbox.map(({ userId }) => userId).sort()).toEqual([
        childTutor,
        recipient,
      ]);
      expect(new Set(f.notices.map(({ _id }) => _id)).size).toBe(2);
      await askForChild(21).send(input).expect(200, pending.body);
      expect(f.outbox).toHaveLength(2);
      const createdAt = f.stored(id).createdAt;
      const pushFor = (owner: string, animalId: string) =>
        f.store.fencePendingPush(
          id,
          owner,
          animalId,
          createdAt,
          createdAt,
          f.session,
          f.connection,
        );
      await expect(pushFor(childTutor, another)).resolves.toBe(true);
      await expect(pushFor(childTutor, target)).resolves.toBe(false);
      await get('other', id).expect(404);
      for (const tutor of [recipient, childTutor]) {
        const details = await get(tutor, id).expect(200);
        expect(details.body).toMatchObject({
          id,
          senderName: 'Lorena Villa',
          responderName: null,
        });
      }
      expect(JSON.stringify(f.outbox)).not.toContain('Lorena Villa');
      const inbox = await get(childTutor)
        .query({ direction: 'INCOMING' })
        .expect(200);
      expect(inbox.body).toMatchObject({
        items: [
          {
            id,
            familyChild: {
              approvals: { required: 2, accepted: 0, canDecide: true },
            },
          },
        ],
      });
      const partial = await decide(id, recipient, 'ACCEPT').expect(200);
      expect(partial.body).toMatchObject({
        status: 'PENDING',
        familyChild: {
          approvals: {
            required: 2,
            accepted: 1,
            viewerDecision: 'ACCEPT',
            canDecide: false,
          },
        },
      });
      await get(actor, id)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            status: 'PENDING',
            responderName: 'María Ruiz',
          });
        });
      f.users[1].name = 'María cambió su nombre';
      await decide(id, recipient, 'ACCEPT').expect(200, partial.body);
      await expect(pushFor(recipient, target)).resolves.toBe(false);
      expect(f.appendApprovedChild).not.toHaveBeenCalled();
      const final = await decide(id, childTutor, childDecision).expect(200);
      const accepted = childDecision === 'ACCEPT';
      expect(final.body).toMatchObject({
        status: accepted ? 'ACCEPTED' : 'REJECTED',
      });
      expect(f.appendApprovedChild).toHaveBeenCalledTimes(accepted ? 1 : 0);
      expect(f.branchRows.get(branchId)).toMatchObject({
        partner: { id: target },
        children: accepted ? [{ id: another }] : [],
      });
      expect(f.notices.filter(({ userId }) => userId === actor)).toEqual([
        expect.objectContaining({
          type: 'ANIMAL_GENEALOGY_APPROVAL_ACCEPTED',
          responderName: 'María Ruiz',
        }),
        expect.objectContaining({
          type: accepted
            ? 'ANIMAL_GENEALOGY_ACCEPTED'
            : 'ANIMAL_GENEALOGY_REJECTED',
          responderName: 'Camila Ríos',
        }),
      ]);
      f.users[2].name = 'Camila cambió su nombre';
      await get(actor, id)
        .expect(200)
        .expect(({ body }) => {
          expect(body).toMatchObject({
            senderName: 'Lorena Villa',
            responderName: 'Camila Ríos',
          });
        });
      await decide(id, childTutor, childDecision).expect(200, final.body);
      expect(f.notices).toHaveLength(6);
      expect(f.outbox).toHaveLength(3);
      expect(JSON.stringify(f.outbox)).not.toMatch(/María Ruiz|Camila Ríos/);
    },
  );

  it('asks an outside tutor once when their account owns both the partner and the registered child', async () => {
    const body = {
      familyBranchId: branchId,
      child: { type: 'REGISTERED', animalId: another },
    };
    const pending = await askForChild(21).send(body).expect(201);
    expect(pending.body).toMatchObject({
      familyChild: { approvals: { required: 1, accepted: 0 } },
    });
    expect(f.outbox).toHaveLength(1);
    await decide(idOf(pending), recipient, 'ACCEPT').expect(200);
    expect(f.appendApprovedChild).toHaveBeenCalledTimes(1);
  });

  it('uses a null sender name when the initiating tutor has no visible name', async () => {
    f.users[0].name = ' ';
    const sent = await send(60).expect(201);
    const details = await get(recipient, idOf(sent)).expect(200);
    expect(details.body).toMatchObject({ senderName: null });
  });

  it('accepts a manual child from either side of a branch and leaves the branch intact on rejection', async () => {
    const input = {
      familyBranchId: branchId,
      child: { type: 'MANUAL', details: { name: 'Lilo' } },
    };
    const rejected = idOf(
      await askForChild(21, target, recipient).send(input).expect(201),
    );
    await decide(rejected, actor, 'REJECT').expect(200);
    expect(f.appendApprovedChild).not.toHaveBeenCalled();
    const pending = await askForChild(22, target, recipient)
      .send(input)
      .expect(201);
    expect(pending.body).toMatchObject({
      familyChild: { child: { name: 'Lilo', treeAnimalId: target } },
    });
    await decide(idOf(pending), actor, 'ACCEPT').expect(200);
    expect(f.appendApprovedChild).toHaveBeenCalledWith(
      expect.objectContaining({ id: branchId }),
      expect.objectContaining({ id: branchId }),
      expect.objectContaining({
        animalId: target,
        familyPartnerId: source,
        name: 'Lilo',
      }),
      [],
      f.session,
    );
  });

  it('requires a confirmed pair when a request starts from a legacy partner link', async () => {
    const input = {
      partnerAnimalId: target,
      child: { type: 'MANUAL', details: { name: 'Lilo' } },
    };
    await askForChild(21).send(input).expect(409);
    f.hasLink.mockResolvedValue(true);
    const pending = idOf(await askForChild(21).send(input).expect(201));
    await decide(pending, recipient, 'ACCEPT').expect(200);
    expect(f.appendApprovedChild).toHaveBeenCalledWith(
      null,
      expect.objectContaining({ revision: 1 }),
      expect.objectContaining({ animalId: source }),
      [],
      f.session,
    );
  });

  it('invalidates a child approval for the ended pair and accepts a new child in the same branch', async () => {
    const input = {
      familyBranchId: branchId,
      child: { type: 'MANUAL', details: { name: 'Lilo' } },
    };
    const pending = idOf(await askForChild(21).send(input).expect(201));
    const branch = f.branchRows.get(branchId)!;
    f.branchRows.set(branchId, { ...branch, partnershipEnded: true });
    await decide(pending, recipient, 'ACCEPT').expect(409);
    expect(f.appendApprovedChild).not.toHaveBeenCalled();
    const child = await askForChild(22)
      .send({
        familyBranchId: branchId,
        child: { type: 'REGISTERED', animalId: another },
      })
      .expect(201);
    await decide(idOf(child), recipient, 'ACCEPT').expect(200);
    expect(f.branchRows.get(branchId)).toMatchObject({
      id: branchId,
      partner: null,
      children: [{ id: another }],
    });
  });

  it('cancels a family request when ownership of the registered child changes', async () => {
    const input = {
      familyBranchId: branchId,
      child: { type: 'REGISTERED', animalId: another },
    };
    f.controls[2].ownerId = actor;
    f.animals[2].ownerId = actor;
    const id = idOf(await askForChild(21).send(input).expect(201));
    f.controls[2].ownershipVersion++;
    expect(
      genealogyRequestState(
        f.stored(id),
        new Date().toISOString(),
        new Map(
          f.controls.map(({ animalId, ownerId, ownershipVersion }) => [
            animalId,
            { ownerId, ownershipVersion },
          ]),
        ),
      ),
    ).toMatchObject({ status: 'CANCELLED', closureReason: 'OWNER_CHANGED' });
    await f.store.closeForOwnershipChange(
      another,
      new Date().toISOString(),
      f.session,
      f.connection,
    );
    await decide(id, recipient, 'ACCEPT').expect(409);
    expect(f.appendApprovedChild).not.toHaveBeenCalled();
  });

  it('rejects a client family branch identifier before persisting a request or notice', async () => {
    const payload = {
      animalId: source,
      relativeAnimalId: target,
      relationship: 'CHILD',
    };
    await request(app.getHttpServer())
      .post(endpoint)
      .set('Authorization', `Bearer ${actor}`)
      .set('Idempotency-Key', uuid(10))
      .send({ ...payload, familyBranchId: another })
      .expect(400)
      .expect(({ body }) => {
        expect(body).toMatchObject({ message: 'Bad Request Exception' });
      });
    expect(f.rows).toHaveLength(0);
    expect(f.notices).toHaveLength(0);
    expect(f.outbox).toHaveLength(0);
    await send(10).expect(201);
  });

  it('requests a generic parent, then confirms the role from the relative’s registered sex', async () => {
    await send(10, target, actor, 'MOTHER').expect(400);
    const created = await send(11, target, actor, 'PARENT').expect(201);
    expect(created.body).toMatchObject({
      relationship: 'PARENT',
      status: 'PENDING',
    });
    expect(f.notices[0].text).toContain('progenitor');
    await decide(idOf(created), recipient, 'ACCEPT').expect(200);
    expect(f.saveLink).toHaveBeenLastCalledWith(
      expect.objectContaining({
        leftId: target,
        rightId: source,
        parentRole: 'FATHER',
      }),
      f.session,
      f.connection,
    );
  });

  it('asks the mother’s owner to confirm a link to an existing child', async () => {
    f.animals[1].sex = 'Hembra';
    const created = await send(10, target, actor, 'MOTHER').expect(201);
    expect(created.body).toMatchObject({
      source: { animalId: source },
      target: { animalId: target },
      relationship: 'MOTHER',
      status: 'PENDING',
    });
    expect(f.notices[0]).toMatchObject({ userId: recipient, animalId: target });
    expect(f.saveLink).not.toHaveBeenCalled();
    await decide(idOf(created), recipient, 'ACCEPT').expect(200);
    expect(f.saveLink).toHaveBeenCalledTimes(1);
    expect(f.saveLink).toHaveBeenCalledWith(
      expect.objectContaining({
        leftId: target,
        rightId: source,
        parentRole: 'MOTHER',
      }),
      f.session,
      f.connection,
    );
  });

  it('opens for exactly 30 days, deduplicates intent, and returns only the participant preview', async () => {
    const created = await send(10).expect(201);
    const body = created.body as {
      id: string;
      createdAt: string;
      expiresAt: string;
    };
    expect(Date.parse(body.expiresAt) - Date.parse(body.createdAt)).toBe(
      30 * 86400000,
    );
    expect(created.body).toMatchObject({
      status: 'PENDING',
      direction: 'OUTGOING',
      source: { animalId: source },
      target: { animalId: target },
    });
    expect(JSON.stringify(created.body)).not.toMatch(
      /ownerId|ownershipVersion|activeLinkId|recipientId|senderId/,
    );
    await send(10).expect(200, created.body);
    await send(11).expect(409);
    await send(10, another).expect(409);
    await send(12, another, recipient).expect(403);
    await get('unrelated', body.id).expect(404);
    expect(f.indexes).toContainEqual(
      expect.objectContaining({
        key: { activeLinkId: 1 },
        sparse: true,
        unique: true,
      }),
    );
    expect(f.rows).toHaveLength(1);
    expect(f.notices).toHaveLength(1);
    expect(f.notices[0]).toMatchObject({
      userId: recipient,
      type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
      genealogyRequestId: body.id,
      animalId: target,
      itemIds: [],
    });
    expect(f.outbox).toHaveLength(1);
    expect(f.outbox[0]).toMatchObject({
      notificationId: f.notices[0]._id,
      pushProtocol: 'GENEALOGY_RECEIVED_V1',
    });
  });

  it('accepts only as recipient, saves the link in the same transaction, and replays the outcome', async () => {
    const id = idOf(await send(10).expect(201));
    await decide(id, actor, 'ACCEPT').expect(403);
    await cancel(id, recipient).expect(403);
    f.controls[0].transferLock = { transferId: 'reserved' };
    await decide(id, recipient, 'ACCEPT').expect(409);
    expect(f.saveLink).not.toHaveBeenCalled();
    f.controls[0].transferLock = undefined;
    f.saveLink.mockRejectedValueOnce(
      new ConflictError(
        'This parental relationship would create a genealogy cycle',
      ),
    );
    await decide(id, recipient, 'ACCEPT').expect(409);
    expect(f.stored(id).status).toBe('PENDING');
    const accepted = await decide(id, recipient, 'ACCEPT').expect(200);
    expect(accepted.body).toMatchObject({
      status: 'ACCEPTED',
      direction: 'INCOMING',
    });
    expect(f.saveLink).toHaveBeenLastCalledWith(
      expect.objectContaining({
        leftId: source,
        rightId: target,
        parentRole: 'MOTHER',
      }),
      f.session,
      f.connection,
    );
    expect(f.ownerRows.updateOne).toHaveBeenCalledWith(
      {
        animalId: source,
        ownerId: actor,
        ownershipVersion: 1,
        transferLock: { $exists: false },
      },
      { $inc: { genealogyRequestRevision: 1 } },
      { session: f.session },
    );
    await decide(id, recipient, 'ACCEPT').expect(200, accepted.body);
    await decide(id, recipient, 'REJECT').expect(409);
    expect(f.saveLink).toHaveBeenCalledTimes(2);
    expect(f.notices.slice(1)).toMatchObject([
      {
        userId: actor,
        animalId: source,
        type: 'ANIMAL_GENEALOGY_ACCEPTED',
        responderName: 'María Ruiz',
      },
      {
        userId: recipient,
        animalId: target,
        type: 'ANIMAL_GENEALOGY_RESPONSE_ACCEPTED',
      },
    ]);
    expect(f.outbox).toHaveLength(2);
    expect(f.outbox[1]).toMatchObject({
      userId: actor,
      notificationId: f.notices[1]._id,
      genealogyRequestId: id,
      pushProtocol: 'GENEALOGY_DECISION_V1',
    });
    await get(actor, id)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ responderName: 'María Ruiz' });
      });
  });

  it('keeps resolved requests readable when no decision name was saved', async () => {
    const id = idOf(await send(10).expect(201));
    await decide(id, recipient, 'ACCEPT').expect(200);
    delete f.stored(id).responderName;
    await get(actor, id)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          status: 'ACCEPTED',
          responderName: null,
        });
      });
  });

  it('releases the pending slot on cancellation, rejection and expiry', async () => {
    const first = idOf(await send(10).expect(201));
    expect((await cancel(first, actor).expect(200)).body).toMatchObject({
      status: 'CANCELLED',
    });
    await cancel(first, actor).expect(200);
    const next = idOf(await send(11).expect(201));
    expect(
      (await decide(next, recipient, 'REJECT').expect(200)).body,
    ).toMatchObject({ status: 'REJECTED' });
    const expiring = idOf(await send(12).expect(201));
    const row = f.stored(expiring);
    expect(genealogyRequestState(row, row.expiresAt, new Map()).status).toBe(
      'EXPIRED',
    );
    row.expiresAt = '2000-01-01T00:00:00.000Z';
    expect((await get(recipient, expiring).expect(200)).body).toMatchObject({
      status: 'EXPIRED',
    });
    expect(f.stored(expiring).status).toBe('PENDING');
    await f.store.expireBatch(100);
    await f.store.expireBatch(100);
    expect(f.stored(expiring)).toMatchObject({ status: 'EXPIRED' });
    expect(f.stored(expiring).activeLinkId).toBeUndefined();
    await decide(expiring, recipient, 'ACCEPT').expect(409);
    await send(13).expect(201);
    expect(
      f.notices.filter(
        (row) => row.type !== 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
      ),
    ).toMatchObject([
      {
        genealogyRequestId: next,
        userId: actor,
        type: 'ANIMAL_GENEALOGY_REJECTED',
        responderName: 'María Ruiz',
      },
      {
        genealogyRequestId: next,
        userId: recipient,
        type: 'ANIMAL_GENEALOGY_RESPONSE_REJECTED',
      },
      {
        genealogyRequestId: expiring,
        userId: actor,
        type: 'ANIMAL_GENEALOGY_EXPIRED',
      },
    ]);
    expect(f.outbox).toHaveLength(5);
    expect(f.saveLink).not.toHaveBeenCalled();
  });

  it.each([
    ['ACCEPT', 'ANIMAL_GENEALOGY_ACCEPTED', 'ACCEPTED'],
    ['REJECT', 'ANIMAL_GENEALOGY_REJECTED', 'REJECTED'],
  ] as const)(
    'sends the final sibling decision only to the sender (%s)',
    async (action, type, status) => {
      const id = idOf(await send(10, target, actor, 'SIBLING').expect(201));
      expect(f.notices[0]).toMatchObject({
        type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
        title: 'Vincular a Madera y Nogal como hermanos',
        genealogySibling: {
          relationship: 'SIBLING',
          sourceName: 'Madera',
          targetName: 'Nogal',
        },
      });
      const final = await decide(id, recipient, action).expect(200);
      await decide(id, recipient, action).expect(200, final.body);
      expect(final.body).toMatchObject({ status, relationship: 'SIBLING' });
      const notice = f.notices.find((row) => row.type === type)!;
      expect(notice).toMatchObject({
        userId: actor,
        genealogyRequestId: id,
        title:
          action === 'ACCEPT'
            ? 'Vínculo de hermanos establecido'
            : 'Solicitud de parentesco rechazada',
        genealogySibling: {
          relationship: 'SIBLING',
          sourceName: 'Madera',
          targetName: 'Nogal',
        },
      });
      expect(f.outbox).toHaveLength(2);
      expect(f.outbox[1]).toMatchObject({
        userId: actor,
        notificationId: notice._id,
        pushProtocol: 'GENEALOGY_DECISION_V1',
      });
      const resolvedAt = f.stored(id).resolvedAt!;
      await expect(
        f.store.fenceDecisionPush(
          id,
          actor,
          source,
          type,
          resolvedAt,
          f.session,
          f.connection,
        ),
      ).resolves.toBe(true);
      await expect(
        f.store.fenceDecisionPush(
          id,
          recipient,
          target,
          type,
          resolvedAt,
          f.session,
          f.connection,
        ),
      ).resolves.toBe(false);
      f.controls[0].ownershipVersion++;
      await expect(
        f.store.fenceDecisionPush(
          id,
          actor,
          source,
          type,
          resolvedAt,
          f.session,
          f.connection,
        ),
      ).resolves.toBe(false);
    },
  );

  it('blocks a stale approval even when an animal returned to the same owner and closes requests at a direct transfer', async () => {
    const old = idOf(await send(10).expect(201));
    f.controls[1].ownershipVersion = 3;
    expect((await get(recipient, old).expect(200)).body).toMatchObject({
      status: 'CANCELLED',
      closureReason: 'OWNER_CHANGED',
    });
    await decide(old, recipient, 'ACCEPT').expect(409);
    expect(f.stored(old)).toMatchObject({
      status: 'CANCELLED',
      closureReason: 'OWNER_CHANGED',
    });
    const next = idOf(await send(11).expect(201));
    await f.store.closeForOwnershipChange(
      source,
      new Date().toISOString(),
      f.session,
      f.connection,
    );
    expect(f.stored(next)).toMatchObject({
      status: 'CANCELLED',
      closureReason: 'OWNER_CHANGED',
    });
    expect(f.stored(next).activeLinkId).toBeUndefined();
    await decide(next, recipient, 'ACCEPT').expect(409);
    expect(f.saveLink).not.toHaveBeenCalled();
  });

  it('scopes its cursors to the bearer and direction', async () => {
    await send(10).expect(201);
    await send(11, another).expect(201);
    const page = await get(actor)
      .query({ direction: 'OUTGOING', limit: 1 })
      .expect(200);
    const { nextCursor } = page.body as { nextCursor: string };
    expect(nextCursor).toBeDefined();
    await get(actor)
      .query({ direction: 'OUTGOING', limit: 1, cursor: nextCursor })
      .expect(200);
    await get(actor)
      .query({ direction: 'INCOMING', cursor: nextCursor })
      .expect(400);
    await get(recipient)
      .query({ direction: 'OUTGOING', cursor: nextCursor })
      .expect(400);
  });

  it('fences a pending push to the current owner and suppresses expired or resolved requests', async () => {
    const id = idOf(await send(10).expect(201));
    const row = f.stored(id);
    const fence = (at: string, user = recipient) =>
      f.store.fencePendingPush(
        id,
        user,
        target,
        row.createdAt,
        at,
        f.session,
        f.connection,
      );
    await expect(fence(row.createdAt, actor)).resolves.toBe(false);
    await expect(fence(row.expiresAt)).resolves.toBe(false);
    f.controls[0].ownershipVersion = 2;
    await expect(fence(row.createdAt)).resolves.toBe(false);
    f.controls[0].ownershipVersion = 1;
    await expect(fence(row.createdAt)).resolves.toBe(true);
    expect(row.inboundPushRevision).toBe(1);
    await decide(id, recipient, 'REJECT').expect(200);
    await expect(fence(row.createdAt)).resolves.toBe(false);
    expect(row.inboundPushRevision).toBe(1);
  });
});
