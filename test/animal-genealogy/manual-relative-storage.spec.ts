import { ServiceUnavailableException } from '@nestjs/common';
import type { Connection } from 'mongoose';
import { MongoManualRelatives } from '../../src/context/animal-genealogy/infrastructure/mongo-manual-relatives';

describe('Manual genealogy startup preparation', () => {
  function fixture(existing: boolean) {
    const name = 'animal_genealogy_manual_relatives';
    let created = existing;
    let indexed = existing;
    const listCollections = jest.fn(() => ({
      toArray: () =>
        Promise.resolve(created ? [{ name, type: 'collection' }] : []),
    }));
    const createCollection = jest.fn(() => {
      created = true;
      return Promise.resolve();
    });
    const createIndex = jest.fn(() => {
      indexed = true;
      return Promise.resolve();
    });
    const findOne = jest.fn().mockResolvedValue(null);
    const collection = jest.fn(() => ({
      listIndexes: () => ({
        toArray: () =>
          Promise.resolve(indexed ? [{ key: { animalId: 1, _id: 1 } }] : []),
      }),
      createIndex,
      findOne,
    }));
    const db = { listCollections, createCollection, collection };
    const adapter = new MongoManualRelatives({ db } as unknown as Connection);
    return {
      adapter,
      name,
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
    expect(f.createCollection).toHaveBeenCalledTimes(1);
    expect(f.createCollection).toHaveBeenCalledWith(f.name, expect.any(Object));
    expect(f.createIndex).toHaveBeenCalledTimes(1);
    expect(f.createIndex).toHaveBeenCalledWith(
      { animalId: 1, _id: 1 },
      expect.objectContaining({ collation: { locale: 'simple' } }),
    );
    await f.adapter.find('animal', 'relative');
    expect(f.findOne).toHaveBeenCalledWith(
      { animalId: 'animal', _id: 'relative' },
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
