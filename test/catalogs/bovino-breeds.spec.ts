import { CatalogsSeeder } from '../../src/context/catalogs/application/catalogs-seeder';
import {
  AnimalPurpose,
  Breed,
} from '../../src/context/catalogs/domain/catalogs';
import type { CatalogsRepository } from '../../src/context/catalogs/domain/catalogs-repository';

describe('Bovino breed seeding', () => {
  it('fills all three purpose lists and repairs existing breed IDs without duplicating them', async () => {
    const bovino = 'bovino';
    const purposeIds = new Map([
      ['Carne', 'carne'],
      ['Leche', 'leche'],
      ['Doble propósito', 'doble'],
    ]);
    const rows = new Map([
      ['Cebú', new Breed('existing-cebu', 'Cebú', bovino, ['carne'])],
      [
        'Mestizo comercial',
        new Breed('existing-mestizo', 'Mestizo comercial', bovino),
      ],
    ]);
    const saveBreed = jest.fn((breed: Breed) => {
      rows.set(breed.name, breed);
      return Promise.resolve();
    });
    const catalog = {
      findAnimalPurposeByNameAndSpecies: (name: string) =>
        Promise.resolve(new AnimalPurpose(purposeIds.get(name)!, name, bovino)),
      findBreedByNameAndSpecies: (name: string) =>
        Promise.resolve(rows.get(name) ?? null),
      saveBreed,
    } as unknown as CatalogsRepository;
    const seeder = new CatalogsSeeder(catalog);
    await seeder['seedBovinoBreeds'](new Map([['Bovino', bovino]]));
    for (const [name, id] of [
      ['Cebú', 'existing-cebu'],
      ['Mestizo comercial', 'existing-mestizo'],
    ]) {
      expect(rows.get(name)).toMatchObject({
        id,
        purposeIds: ['carne', 'leche', 'doble'],
      });
    }
    expect(
      [...purposeIds.values()].map(
        (purposeId) =>
          [...rows.values()].filter(({ purposeIds }) =>
            purposeIds?.includes(purposeId),
          ).length,
      ),
    ).toEqual([18, 10, 10]);
    saveBreed.mockClear();
    await seeder['seedBovinoBreeds'](new Map([['Bovino', bovino]]));
    expect(saveBreed).not.toHaveBeenCalled();
  });
});
