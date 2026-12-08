import { Animal } from '../../../src/context/animal/domain/animal';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { ConflictError } from '../../../src/context/shared/domain/errors/ConflictError';

describe('Mongo animal inactivation writes', () => {
  const deceased = Animal.fromPrimitives({
    id: '123e4567-e89b-12d3-a456-426614174000',
    name: 'Buddy',
    species: 'PERRO',
    breed: 'Golden Retriever',
    code: 'AR-C001',
    sex: 'MALE',
    reproductiveStatus: 'NEUTERED',
    hasChip: false,
    isAssociationMember: false,
    temperament: [],
    diagnosis: [],
    ownerId: '123e4567-e89b-12d3-a456-426614174001',
    updatedAt: '2026-12-07T02:00:00.000Z',
    isActive: false,
    deactivationReason: 'Fallecimiento del paciente',
    deathDate: '2026-12-06',
  });
  deceased.deactivatedAt = new Date('2026-12-07T02:00:00.000Z');

  const exec = jest.fn();
  const updateOne = jest
    .fn<
      { exec: typeof exec },
      [Record<string, unknown>, Record<string, unknown>]
    >()
    .mockReturnValue({ exec });
  const repository = new MongoAnimalRepository({ updateOne } as never);

  beforeEach(() => jest.clearAllMocks());

  it('leaves life status fields intact during photo or diagnosis writes', async () => {
    exec.mockResolvedValue({ matchedCount: 1, modifiedCount: 1 });

    await expect(repository.update(deceased)).resolves.toBe(true);

    expect(updateOne).toHaveBeenCalledWith(
      { id: deceased.id.value },
      expect.any(Object),
    );
    const fields = updateOne.mock.calls[0][1];
    for (const field of [
      'isActive',
      'deactivationReason',
      'deathDate',
      'deactivatedAt',
      'weight',
    ]) {
      expect(fields).not.toHaveProperty(field);
    }
  });

  it('writes the date with the status and rejects a stale inactivation', async () => {
    const previous = Animal.fromPrimitives({
      ...deceased.toPrimitives(),
      isActive: true,
      deactivationReason: undefined,
      deathDate: undefined,
    });
    exec.mockResolvedValue({ matchedCount: 0, modifiedCount: 0 });

    await expect(repository.update(deceased, previous)).rejects.toBeInstanceOf(
      ConflictError,
    );

    expect(updateOne).toHaveBeenCalledWith(
      {
        id: previous.id.value,
        updatedAt: previous.updatedAt,
        isActive: { $ne: false },
        deactivationReason: null,
        deathDate: null,
        weight: { $in: [null, 0] },
      },
      expect.objectContaining({
        isActive: false,
        deactivationReason: deceased.deactivationReason,
        deathDate: deceased.deathDate,
        deactivatedAt: deceased.deactivatedAt,
      }),
    );
  });
});
