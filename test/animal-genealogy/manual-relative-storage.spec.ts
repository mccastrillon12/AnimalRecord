import { ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';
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
});
