import { ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';
import type { ManualRelativeRecord } from '../../src/context/animal-genealogy/domain/manual-relative';
import { MongoManualRelatives } from '../../src/context/animal-genealogy/infrastructure/mongo-manual-relatives';
import { MongoRegisteredGenealogy } from '../../src/context/animal-genealogy/infrastructure/mongo-registered-genealogy';

describe('Manual genealogy startup preparation', () => {
  function fixture(existing: boolean) {
    const name = 'animal_genealogy_manual_relatives';
    const history = 'animal_genealogy_history';
    const created = new Set(existing ? [name, history] : []);
    const indexes = new Map<string, object>(
      existing
        ? [
            [name, { animalId: 1, _id: 1 }],
            [history, { periodId: 1, kind: 1, _id: 1 }],
          ]
        : [],
    );
    const listCollections = jest.fn(() => ({
      toArray: () =>
        Promise.resolve(
          [...created].map((name) => ({ name, type: 'collection' })),
        ),
    }));
    const createCollection = jest.fn((name: string) => {
      created.add(name);
      return Promise.resolve();
    });
    const createIndex = jest.fn();
    const findOne = jest.fn().mockResolvedValue(null);
    const toArray = jest.fn().mockResolvedValue([]);
    const find = jest.fn().mockReturnValue({
      limit: () => ({ toArray }),
    });
    const findOneAndUpdate = jest.fn();
    const collection = jest.fn((name: string) => ({
      listIndexes: () => ({
        toArray: () =>
          Promise.resolve(
            indexes.has(name) ? [{ key: indexes.get(name) }] : [],
          ),
      }),
      createIndex: (key: object, options: object) => {
        indexes.set(name, key);
        createIndex(key, options);
        return Promise.resolve();
      },
      findOne,
      find,
      findOneAndUpdate,
    }));
    const db = { listCollections, createCollection, collection };
    const connection = { db } as unknown as Connection;
    const adapter = new MongoManualRelatives(
      connection,
      new MongoRegisteredGenealogy(connection),
    );
    return {
      adapter,
      name,
      history,
      createCollection,
      createIndex,
      collection,
      findOne,
      find,
      toArray,
      findOneAndUpdate,
    };
  }

  it('creates the collection and index on the application connection and can start again', async () => {
    const f = fixture(false);
    await f.adapter.onModuleInit();
    await f.adapter.onModuleInit();
    expect(f.createCollection).toHaveBeenCalledTimes(2);
    expect(f.createCollection).toHaveBeenCalledWith(f.name, expect.any(Object));
    expect(f.createCollection).toHaveBeenCalledWith(
      f.history,
      expect.any(Object),
    );
    expect(f.createIndex).toHaveBeenCalledTimes(2);
    expect(f.createIndex).toHaveBeenCalledWith(
      { animalId: 1, _id: 1 },
      expect.objectContaining({ collation: { locale: 'simple' } }),
    );
    await f.adapter.find('animal', 'relative');
    expect(f.findOne).toHaveBeenCalledWith(
      { animalId: 'animal', _id: 'relative', removedAt: { $exists: false } },
      expect.objectContaining({ readConcern: { level: 'majority' } }),
    );
  });

  it('keeps genealogy unavailable if collection preparation fails', async () => {
    const f = fixture(false);
    f.createCollection.mockRejectedValueOnce(new Error('unavailable'));
    await f.adapter.onModuleInit();
    await expect(f.adapter.find('animal', 'relative')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(f.findOne).not.toHaveBeenCalled();
  });

  const legacy: ManualRelativeRecord = {
    _id: 'relative',
    animalId: 'animal',
    anchorId: 'animal',
    relationship: 'CHILD',
    createdAt: '2026-11-29T00:00:00.000Z',
    fingerprint: 'creation',
    name: 'Lila',
    isAlive: true,
  };

  it('uses the accepted request or a unique recorded ownership period to resolve a legacy creator', async () => {
    const f = fixture(true);
    await f.adapter.onModuleInit();
    f.toArray.mockResolvedValueOnce([{ senderId: 'original' }]);
    await expect(f.adapter.creatorId(legacy)).resolves.toBe('original');
    expect(f.find).toHaveBeenCalledWith(
      expect.objectContaining({
        'source.animalId': legacy.animalId,
        'familyChild.manual._id': legacy._id,
        status: 'ACCEPTED',
      }),
      expect.any(Object),
    );
    f.toArray
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ownerId: 'former' }]);
    await expect(f.adapter.creatorId(legacy)).resolves.toBe('former');
    expect(f.find).toHaveBeenLastCalledWith(
      expect.objectContaining({
        startedAtKnown: true,
        startedAt: { $lt: legacy.createdAt },
      }),
      expect.any(Object),
    );
    f.toArray
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ownerId: 'first' }, { ownerId: 'second' }]);
    await expect(f.adapter.creatorId(legacy)).resolves.toBeNull();
    f.findOne.mockResolvedValueOnce({ name: ' Tutora inicial ' });
    await expect(f.adapter.tutorName('former')).resolves.toBe('Tutora inicial');
    expect(f.findOne).toHaveBeenCalledWith(
      { id: 'former' },
      expect.objectContaining({ projection: { _id: 0, name: 1 } }),
    );
  });

  it('updates only the active record at the observed revision and clears optional fields atomically', async () => {
    const f = fixture(true);
    await f.adapter.onModuleInit();
    f.findOneAndUpdate.mockResolvedValueOnce(null);
    await expect(
      f.adapter.updateProfile(
        legacy,
        { name: 'Lila mayor', isAlive: true, deathDate: undefined },
        'former',
      ),
    ).resolves.toBeNull();
    expect(f.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: 'relative',
        animalId: 'animal',
        removedAt: { $exists: false },
        createdByUserId: { $exists: false },
        detailsRevision: { $exists: false },
      },
      {
        $set: { name: 'Lila mayor', isAlive: true, createdByUserId: 'former' },
        $inc: { detailsRevision: 1 },
        $unset: { deathDate: '' },
      },
      expect.objectContaining({
        returnDocument: 'after',
        writeConcern: { w: 'majority' },
      }),
    );
  });
});
