import type { ClientSession, Connection } from 'mongoose';
import { ManualGenealogyTransfer } from '../../src/context/animal-genealogy/application/manual-genealogy-transfer';
import { ManualGenealogyHistoryReader } from '../../src/context/animal-genealogy/application/manual-genealogy-history';
import type { ManualRelativeRecord } from '../../src/context/animal-genealogy/domain/manual-relative';
import type {
  ArchivedManualRelative,
  ManualGenealogyHistory,
} from '../../src/context/animal-genealogy/domain/manual-genealogy-history';
import type { ManualPhotoStorage } from '../../src/context/animal-genealogy/domain/manual-relative-photo';
import { MongoManualRelatives } from '../../src/context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';
import type { ArchiveDefinition } from '../../src/context/animal-transfer/domain/ownership-archive';
import { ConflictError } from '../../src/context/shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../../src/context/shared/domain/errors/ResourceNotFoundError';

const at = '2026-11-28T23:00:42.000Z';
const target = {
  bucket: 'sample-bucket',
  expectedBucketOwner: '123456789012',
  retainUntil: '2032-01-01T00:00:00.000Z',
};
const first: ArchiveDefinition = {
  id: 'archive-a',
  animalId: 'animal',
  ownerId: 'A',
  recipientId: 'B',
  periodId: 'period-a',
  transferId: 'transfer-a',
  ownershipVersion: 1,
};
const second: ArchiveDefinition = {
  ...first,
  id: 'archive-b',
  ownerId: 'B',
  recipientId: 'C',
  periodId: 'period-b',
  transferId: 'transfer-b',
  ownershipVersion: 2,
};
const parent: ManualRelativeRecord = {
  _id: 'parent',
  animalId: 'animal',
  anchorId: 'animal',
  fingerprint: 'fingerprint',
  name: 'Madera',
  relationship: 'MOTHER',
  createdAt: at,
  isAlive: true,
  photo: {
    revision: 'photo-a',
    ownerId: 'A',
    versionId: 's3-a',
    checksum: 'hash',
    contentType: 'image/jpeg',
    size: 10,
    expectedRevision: '0',
  },
};

function fixture() {
  const connectionSession = { inTransaction: () => true } as ClientSession;
  const live = new Map<string, ManualRelativeRecord>([
    [parent._id, structuredClone(parent)],
  ]);
  const history = new Map<
    string,
    ManualGenealogyHistory | ArchivedManualRelative
  >();
  const closed: Array<{
    id: string;
    ownerId: string;
    animalId: string;
    archiveId: string;
    endedAt: string;
    status: string;
  }> = [];
  const bulk = jest.fn(
    (
      ops: Array<{
        updateOne: {
          filter: { _id: string };
          update: { $set: Pick<ManualRelativeRecord, 'photo'> };
        };
      }>,
    ) => {
      for (const {
        updateOne: { filter, update },
      } of ops) {
        const existing = live.get(filter._id);
        if (existing) live.set(filter._id, { ...existing, ...update.$set });
      }
      return Promise.resolve({ modifiedCount: ops.length });
    },
  );
  const insertOne = jest.fn((cut: ManualGenealogyHistory) => {
    history.set(cut._id, structuredClone(cut));
    return Promise.resolve();
  });
  const insertMany = jest.fn((items: ArchivedManualRelative[]) => {
    for (const item of items) history.set(item._id, structuredClone(item));
    return Promise.resolve();
  });
  const cursor = <Row extends { _id: string }>(rows: Row[]) => {
    const order = rows.sort((a, b) => a._id.localeCompare(b._id));
    return {
      sort: () => ({
        limit: (count: number) => ({
          toArray: () =>
            Promise.resolve(structuredClone(order.slice(0, count))),
        }),
        toArray: () => Promise.resolve(structuredClone(order)),
      }),
    };
  };
  const match = (row: object, filter: Record<string, unknown>): boolean =>
    Object.entries(filter).every(([key, expected]) => {
      if (key === '$or' || key === '$nor') {
        const any = (expected as Record<string, unknown>[]).some((clause) =>
          match(row, clause),
        );
        return key === '$or' ? any : !any;
      }
      const actual = key
        .split('.')
        .reduce<unknown>(
          (value, part) =>
            (value as Record<string, unknown> | undefined)?.[part],
          row,
        );
      if (expected && typeof expected === 'object') {
        if ('$exists' in expected)
          return (actual !== undefined) === expected.$exists;
        if ('$gt' in expected)
          return (
            typeof actual === 'string' &&
            typeof expected.$gt === 'string' &&
            actual > expected.$gt
          );
      }
      return actual === expected;
    });
  const updateRows = (
    filter: Record<string, unknown>,
    update: {
      $set?: Partial<ManualRelativeRecord>;
      $unset?: { familyPartnerId: '' };
      $setOnInsert?: ManualRelativeRecord;
    },
  ) => {
    const rows = [...live.values()].filter((row) => match(row, filter));
    if (!rows.length && update.$setOnInsert) {
      live.set(update.$setOnInsert._id, update.$setOnInsert);
      return Promise.resolve({ upsertedCount: 1 });
    }
    for (const row of rows) {
      const next = { ...row, ...update.$set };
      if (update.$unset) delete next.familyPartnerId;
      live.set(next._id, next);
    }
    return Promise.resolve({ upsertedCount: 0, modifiedCount: rows.length });
  };
  const db = {
    listCollections: () => ({
      toArray: () =>
        Promise.resolve([
          { name: 'animal_genealogy_history', type: 'collection' },
          { name: 'animal_genealogy_manual_relatives', type: 'collection' },
        ]),
    }),
    collection: (name: string) => {
      if (name === 'animal_ownership_controls')
        return { updateOne: () => Promise.resolve({ modifiedCount: 1 }) };
      if (name === 'animal_ownership_periods')
        return {
          findOne: (filter: Record<string, unknown>) =>
            Promise.resolve(closed.find((row) => match(row, filter)) ?? null),
        };
      if (name === 'animal_genealogy_history')
        return {
          listIndexes: () => ({
            toArray: () =>
              Promise.resolve([{ key: { periodId: 1, kind: 1, _id: 1 } }]),
          }),
          insertOne,
          insertMany,
          find: (filter: Record<string, unknown>) =>
            cursor([...history.values()].filter((row) => match(row, filter))),
          findOne: (filter: Record<string, unknown>) =>
            Promise.resolve(
              [...history.values()].find((row) => match(row, filter)) ?? null,
            ),
        };
      return {
        listIndexes: () => ({
          toArray: () => Promise.resolve([{ key: { animalId: 1, _id: 1 } }]),
        }),
        bulkWrite: bulk,
        find: (filter: Record<string, unknown>) =>
          cursor([...live.values()].filter((row) => match(row, filter))),
        findOne: (filter: Record<string, unknown>) =>
          Promise.resolve(
            [...live.values()].find((row) => match(row, filter)) ?? null,
          ),
        updateOne: updateRows,
        updateMany: updateRows,
      };
    },
  };
  const connection = {
    db,
    transaction: (work: (session: ClientSession) => Promise<unknown>) =>
      work(connectionSession),
  } as unknown as Connection;
  const store = new MongoManualRelatives(
    connection,
    new MongoRegisteredGenealogy(connection),
  );
  const copies = jest
    .fn<Promise<string[]>, Parameters<ManualPhotoStorage['copyForTransfer']>>()
    .mockResolvedValueOnce(['past-a', 'active-b'])
    .mockResolvedValueOnce(['past-b', 'active-c']);
  const download = jest
    .fn<
      ReturnType<ManualPhotoStorage['download']>,
      Parameters<ManualPhotoStorage['download']>
    >()
    .mockResolvedValue({
      downloadUrl: 'https://example.invalid/signed',
      expiresIn: 300,
    });
  const storage: ManualPhotoStorage = {
    copyForTransfer: copies,
    download,
    write: jest.fn(),
  };
  const transfers = new ManualGenealogyTransfer(store, storage);
  const reader = new ManualGenealogyHistoryReader(store, storage);
  const close = (archive: ArchiveDefinition) =>
    closed.push({
      id: archive.periodId,
      ownerId: archive.ownerId,
      animalId: archive.animalId,
      archiveId: archive.id,
      endedAt: at,
      status: 'CLOSED',
    });
  return {
    store,
    transfers,
    reader,
    close,
    connection,
    connectionSession,
    live,
    copies,
    download,
    insertOne,
  };
}

describe('Genealogy across consecutive ownership periods', () => {
  it('keeps a detached manual partner and its photo transferable without restoring its former link', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    f.live.set(parent._id, {
      ...parent,
      relationship: 'PARTNER',
      detachedPartner: true,
    });
    expect(await f.store.list(first.animalId, 20)).toEqual([]);
    const cut = await f.transfers.prepare(first, target);
    expect(cut.rows).toHaveLength(1);
    expect(cut.rows[0].recipientPhoto?.ownerId).toBe('B');
    await f.store.commitCut(cut, first, at, f.connectionSession, f.connection);
    f.close(first);
    expect(await f.store.find(first.animalId, parent._id)).toMatchObject({
      detachedPartner: true,
      photo: { ownerId: 'B' },
    });
    expect((await f.reader.list('A', first.periodId, 20)).items).toEqual([]);
    expect(
      await f.store.findArchived(first.periodId, parent._id),
    ).toMatchObject({ photo: { ownerId: 'A' } });
  });
  it('rejects a manual add whose validated anchor was removed before the save', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    expect(await f.store.find(parent.animalId, parent._id)).not.toBeNull();
    await f.store.retire(parent, f.connectionSession);
    const child: ManualRelativeRecord = {
      ...parent,
      _id: 'new-relative',
      anchorId: parent._id,
      relationship: 'CHILD',
      photo: undefined,
    };
    await expect(f.store.save(child, [parent._id])).rejects.toBeInstanceOf(
      ResourceNotFoundError,
    );
    expect(f.live.has(child._id)).toBe(false);
  });
  it('retires a manual partner while preserving both forms of legacy child references and the old cut', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    const partner: ManualRelativeRecord = {
      ...parent,
      relationship: 'PARTNER',
    };
    f.live.set(partner._id, partner);
    const firstChild: ManualRelativeRecord = {
      ...parent,
      _id: 'first-child',
      relationship: 'CHILD',
      familyPartnerId: partner._id,
      photo: undefined,
    };
    const secondChild: ManualRelativeRecord = {
      ...firstChild,
      _id: 'second-child',
      anchorId: partner._id,
      familyPartnerId: first.animalId,
    };
    const dependent: ManualRelativeRecord = {
      ...firstChild,
      _id: 'other-relative',
      anchorId: partner._id,
      relationship: 'SIBLING',
      familyPartnerId: undefined,
    };
    f.live.set(firstChild._id, firstChild);
    f.live.set(secondChild._id, secondChild);
    f.live.set(dependent._id, dependent);
    await expect(
      f.store.retire(partner, f.connectionSession),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(await f.store.find(first.animalId, partner._id)).not.toBeNull();
    expect(await f.store.find(first.animalId, secondChild._id)).toMatchObject({
      anchorId: partner._id,
    });
    f.live.delete(dependent._id);

    const cut = await f.transfers.prepare(first, target);
    await f.store.commitCut(cut, first, at, f.connectionSession, f.connection);
    f.close(first);
    const livePartner = (await f.store.find(first.animalId, partner._id))!;
    await f.store.retire(livePartner, f.connectionSession);
    await expect(f.store.save(livePartner)).rejects.toBeInstanceOf(
      ConflictError,
    );
    expect(await f.store.find(first.animalId, partner._id)).toBeNull();
    const liveChildren = await f.store.list(first.animalId, 20);
    expect(
      liveChildren.map(({ _id, anchorId, familyPartnerId }) => [
        _id,
        anchorId,
        familyPartnerId,
      ]),
    ).toEqual([
      [firstChild._id, first.animalId, undefined],
      [secondChild._id, first.animalId, undefined],
    ]);
    const history = await f.reader.list('A', first.periodId, 20);
    expect(history.items).toContainEqual(
      expect.objectContaining({ id: partner._id, photoRevision: 'photo-a' }),
    );
    expect(history.items).toContainEqual(
      expect.objectContaining({
        id: secondChild._id,
        anchorId: partner._id,
        familyPartnerId: first.animalId,
      }),
    );
    const next = await f.transfers.prepare(second, target);
    expect(next.rows.map(({ source }) => source._id)).toEqual([
      firstChild._id,
      secondChild._id,
    ]);
    expect(f.copies).toHaveBeenCalledTimes(1);
  });

  it('preserves the explicit manual child and pair in the previous owner’s cut', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    const partner: ManualRelativeRecord = {
      ...parent,
      _id: 'partner',
      relationship: 'PARTNER',
      photo: undefined,
    };
    const child: ManualRelativeRecord = {
      ...parent,
      _id: 'child',
      relationship: 'CHILD',
      familyPartnerId: partner._id,
      photo: undefined,
    };
    f.live.set(partner._id, partner);
    f.live.set(child._id, child);
    const cut = await f.transfers.prepare(first, target);
    await f.store.commitCut(cut, first, at, f.connectionSession, f.connection);
    f.close(first);
    expect(f.live.get(child._id)?.familyPartnerId).toBe(partner._id);
    const history = await f.reader.list('A', first.periodId, 20);
    expect(history.items.find((item) => item.id === child._id)).toMatchObject({
      anchorId: first.animalId,
      familyPartnerId: partner._id,
    });
  });

  it('copies the exact version and gives each former owner their own immutable cut', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    const cutA = await f.transfers.prepare(first, target);
    expect(f.copies).toHaveBeenCalledWith(
      'users/A/animals/animal/genealogy/parent/photos/photo-a',
      expect.objectContaining({ versionId: 's3-a' }),
      [
        'users/A/animals/animal/ownership-archives/archive-a/genealogy/parent/photos/photo-a',
        expect.stringMatching(
          /^users\/B\/animals\/animal\/genealogy\/parent\/photos\//,
        ),
      ],
      target,
    );
    await f.store.commitCut(cutA, first, at, f.connectionSession, f.connection);
    expect(f.insertOne).toHaveBeenCalledWith(
      expect.objectContaining({ periodId: 'period-a' }),
      { session: f.connectionSession },
    );
    await expect(f.reader.list('A', 'period-a', 20)).rejects.toBeInstanceOf(
      ResourceNotFoundError,
    );
    f.close(first);
    expect(f.live.get('parent')?.photo).toMatchObject({
      ownerId: 'B',
      versionId: 'active-b',
    });
    const liveParent = f.live.get('parent')!;
    f.live.set('parent', {
      ...liveParent,
      name: 'Madera editada',
      photo: {
        ...liveParent.photo!,
        revision: 'photo-b',
        versionId: 's3-b-new',
      },
    });
    f.live.set('sibling', {
      ...parent,
      _id: 'sibling',
      name: 'Pino',
      relationship: 'SIBLING',
      photo: undefined,
    });

    const cutB = await f.transfers.prepare(second, target);
    expect(f.copies.mock.calls[1][1].versionId).toBe('s3-b-new');
    await f.store.commitCut(
      cutB,
      second,
      at,
      f.connectionSession,
      f.connection,
    );
    f.close(second);
    await expect(f.reader.list('A', 'period-a', 20)).resolves.toMatchObject({
      capturedAt: at,
      readOnly: true,
      items: [{ name: 'Madera', photoRevision: 'photo-a' }],
    });
    await expect(f.reader.list('B', 'period-b', 20)).resolves.toMatchObject({
      readOnly: true,
      items: [
        { name: 'Madera editada', photoRevision: 'photo-b' },
        { name: 'Pino' },
      ],
    });
    await expect(f.reader.list('C', 'period-a', 20)).rejects.toBeInstanceOf(
      ResourceNotFoundError,
    );
    await f.reader.download('A', 'period-a', 'parent');
    expect(f.download).toHaveBeenCalledWith(
      'users/A/animals/animal/ownership-archives/archive-a/genealogy/parent/photos/photo-a',
      'past-a',
    );
    expect(f.live.get('parent')?.photo).toMatchObject({
      ownerId: 'C',
      versionId: 'active-c',
    });
  });

  it('does not publish if the live tree changed or the transaction belongs to another connection', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    const cut = await f.transfers.prepare(first, target);
    const other = {} as Connection;
    await expect(
      f.store.commitCut(cut, first, at, f.connectionSession, other),
    ).rejects.toBeInstanceOf(ConflictError);
    await expect(
      f.store.commitCut(
        cut,
        first,
        cut.retainUntil,
        f.connectionSession,
        f.connection,
      ),
    ).rejects.toThrow('photo copies have expired');
    f.live.set('parent', { ...parent, name: 'Changed during the copy' });
    await expect(
      f.store.commitCut(cut, first, at, f.connectionSession, f.connection),
    ).rejects.toBeInstanceOf(ConflictError);
    expect(f.insertOne).not.toHaveBeenCalled();
  });

  it('prepares a known empty tree without calling S3', async () => {
    const f = fixture();
    await f.store.onModuleInit();
    f.live.clear();
    const cut = await f.transfers.prepare(first, target);
    expect(f.copies).not.toHaveBeenCalled();
    await f.store.commitCut(cut, first, at, f.connectionSession, f.connection);
    f.close(first);
    await expect(f.reader.list('A', 'period-a', 20)).resolves.toMatchObject({
      items: [],
      readOnly: true,
    });
  });
});
