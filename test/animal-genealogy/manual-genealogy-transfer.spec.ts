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
  const match = (row: object, filter: Record<string, unknown>) =>
    Object.entries(filter).every(
      ([k, v]) => (row as Record<string, unknown>)[k] === v,
    );
  const db = {
    listCollections: () => ({
      toArray: () =>
        Promise.resolve([
          { name: 'animal_genealogy_history', type: 'collection' },
          { name: 'animal_genealogy_manual_relatives', type: 'collection' },
        ]),
    }),
    collection: (name: string) => {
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
          find: ({ periodId, kind }: { periodId: string; kind: string }) =>
            cursor(
              [...history.values()].filter(
                (row) => row.periodId === periodId && row.kind === kind,
              ),
            ),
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
        find: ({
          animalId,
          _id,
        }: {
          animalId: string;
          _id?: { $gt: string };
        }) =>
          cursor(
            [...live.values()].filter(
              (row) => row.animalId === animalId && (!_id || row._id > _id.$gt),
            ),
          ),
      };
    },
  };
  const connection = { db } as unknown as Connection;
  const store = new MongoManualRelatives(connection);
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
