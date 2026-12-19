import { MongoAnimalProfilePictures } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-profile-pictures';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { UpdateAnimalProfilePictureUseCase } from '../../../src/context/animal/application/profile-picture/update-animal-profile-picture.usecase';
import { Animal } from '../../../src/context/animal/domain/animal';
import type { AnimalMediaUploads } from '../../../src/context/animal-media/application/animal-media-uploads';
import { regionalS3ObjectKey } from '../../../src/context/shared/infrastructure/storage/aws-s3-storage.service';
import { ForbiddenError } from '../../../src/context/shared/domain/errors/ForbiddenError';
import { Uuid } from '../../../src/context/shared/domain/value-object/Uuid';
import { archiveAnimal } from '../fixtures/ownership-archive.fixture';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';
import { TransferAcceptanceMongoFixture } from './support/transfer-acceptance-mongo-fixture';
import { readAcceptanceMongoSettings } from './support/transfer-acceptance-mongo-safety';

describe('Animal profile picture removal with Mongo and synthetic S3', () => {
  it('compares the live URL, retries cleanup and preserves a historical reference', async () => {
    const fixture = new TransferAcceptanceMongoFixture();
    try {
      await fixture.open(readAcceptanceMongoSettings(process.env));
      const { connection, rows } = fixture.left;
      const animalId = id(870);
      const ownerId = otpActor;
      const prefix = `users/${ownerId}/animals/${animalId}/`;
      const url = (name: string) =>
        `https://synthetic.s3.us-east-1.amazonaws.com/${prefix}${name}`;
      const old = url('profile_100.jpeg');
      const current = url('profile_101.jpeg');
      const storage = {
        generatePreSignedUploadUrl: jest.fn(),
        deleteFile: jest.fn(),
        getFileKey: (value: string) =>
          regionalS3ObjectKey(value, 'synthetic', 'us-east-1'),
        deleteAnimalProfileObject: jest
          .fn<Promise<void>, [string]>()
          .mockRejectedValueOnce(new Error('synthetic temporary failure'))
          .mockResolvedValue(undefined),
      };
      const pictures = new MongoAnimalProfilePictures(connection, storage);
      await pictures.onModuleInit();
      const animals = new MongoAnimalRepository(rows.animals as never);
      await animals.insert(
        Animal.fromPrimitives({
          ...archiveAnimal,
          id: animalId,
          ownerId,
          profilePictureUrl: old,
        }),
      );
      const confirm = jest.fn().mockResolvedValue(undefined);
      const service = new UpdateAnimalProfilePictureUseCase(
        animals,
        storage,
        { confirm } as unknown as AnimalMediaUploads,
        pictures,
      );
      await expect(service.run(animalId, current, otpOther)).rejects.toThrow(
        ForbiddenError,
      );
      await expect(service.remove(animalId, otpOther)).rejects.toThrow(
        ForbiddenError,
      );
      expect(confirm).not.toHaveBeenCalled();
      const staleAnimal = (await animals.findById(new Uuid(animalId)))!;
      await service.run(animalId, current, ownerId);
      expect(
        await pictures.change({ animalId, ownerId, previousUrl: old }),
      ).toBe(false);
      await animals.update(staleAnimal);
      expect(
        (await animals.findById(new Uuid(animalId)))!.profilePictureUrl,
      ).toBe(current);

      await connection
        .db!.collection('animal_ownership_archive_entries')
        .insertOne({
          id: id(871),
          archiveId: id(872),
          kind: 'ANIMAL',
          resourceId: animalId,
          payload: { profilePictureUrl: current },
        });
      await service.remove(animalId, ownerId);
      await service.remove(animalId, ownerId);
      expect(
        await rows.animals.findOne({ id: animalId }).lean().exec(),
      ).not.toHaveProperty('profilePictureUrl');
      await expect(service.run(animalId, old, ownerId)).rejects.toThrow(
        'retired',
      );

      const jobs = connection.db!.collection<{ _id: string; state: string }>(
        'animal_profile_picture_cleanup',
      );
      const oldKey = storage.getFileKey(old)!;
      const currentKey = storage.getFileKey(current)!;
      expect(await jobs.countDocuments()).toBe(2);
      const due = Date.now() + 1000;
      await pictures.cleanupDue(new Date(due));
      expect(await jobs.findOne({ _id: oldKey })).toMatchObject({
        state: 'PENDING',
      });
      expect(await jobs.findOne({ _id: currentKey })).toMatchObject({
        state: 'PRESERVED',
      });
      await pictures.cleanupDue(new Date(due + 6 * 60_000));
      expect(await jobs.findOne({ _id: oldKey })).toMatchObject({
        state: 'DELETED',
      });
      expect(storage.deleteAnimalProfileObject.mock.calls).toEqual([
        [oldKey],
        [oldKey],
      ]);
    } finally {
      await fixture.close();
    }
  });
});
