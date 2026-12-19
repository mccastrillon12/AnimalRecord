import { AnimalSpecies } from '../../../domain/animalSpecies';
import { AnimalCode } from '../../../domain/animalCode';
import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, type ClientSession } from 'mongoose';
import { AnimalRepository } from '../../../domain/animalRepository';
import { Animal } from '../../../domain/animal';
import { AnimalEntity, AnimalDocument } from './animal.schema';
import { Nullable } from '../../../../shared/domain/Nullable';
import { Uuid } from '../../../../shared/domain/value-object/Uuid';
import { AnimalId } from '../../../domain/animalId';
import { AnimalName } from '../../../domain/animalName';
import { AnimalBreed } from '../../../domain/animalBreed';
import { AnimalSex } from '../../../domain/animalSex';
import { AnimalReproductiveStatus } from '../../../domain/animalReproductiveStatus';
import { AnimalBirthDate } from '../../../domain/animalBirthDate';
import { AnimalHasChip } from '../../../domain/animalHasChip';
import { AnimalIsAssociationMember } from '../../../domain/animalIsAssociationMember';
import { AnimalTemperament } from '../../../domain/animalTemperament';
import { AnimalDiagnosis } from '../../../domain/animalDiagnosis';
import { AnimalWeight } from '../../../domain/animalWeight';
import { AnimalColorAndMarkings } from '../../../domain/animalColorAndMarkings';
import { AnimalAllergies } from '../../../domain/animalAllergies';
import { UserId } from '../../../../user/domain/userId';
import { AnimalHousingType } from '../../../domain/animalHousingType';
import { AnimalPurpose } from '../../../domain/animalPurpose';
import { AnimalFeedingType } from '../../../domain/animalFeedingType';
import { AnimalBirthType } from '../../../domain/animalBirthType';
import { AnimalBirthCondition } from '../../../domain/animalBirthCondition';
import { AnimalFilters } from '../../../domain/animalFilters';
import { ConflictError } from '../../../../shared/domain/errors/ConflictError';
import { MongoAnimalWeights } from '../../../../animal-weight/infrastructure/mongo-animal-weights';

@Injectable()
export class MongoAnimalRepository implements AnimalRepository {
    constructor(
        @InjectModel(AnimalEntity.name) private animalModel: Model<AnimalDocument>,
        @Optional() private readonly weights?: MongoAnimalWeights,
    ) { }

    async insert(animal: Animal): Promise<Animal> {
        const primitives = animal.toPrimitives();

        const weight = primitives.weight;
        const createdAt = primitives.createdAt;
        const weights = this.weights;
        const record = { ...primitives, deactivatedAt: animal.deactivatedAt };
        if (weights && weight !== undefined && createdAt) {
            await this.animalModel.db.transaction(async (session) => {
                await new this.animalModel(record).save({ session });
                await weights.initial(primitives.id, weight, createdAt, session);
            });
        } else {
            await new this.animalModel(record).save();
        }
        return animal;
    }

    async findById(id: Uuid): Promise<Nullable<Animal>> {
        const animal = await this.animalModel.findOne({ id: id.value }).exec();
        if (!animal) return null;

        return this.toDomain(animal);
    }

    async findAll(): Promise<Animal[]> {
        const animals = await this.animalModel.find().exec();
        return animals.map(animal => this.toDomain(animal));
    }

    async findByOwner(ownerId: Uuid): Promise<Animal[]> {
        const animals = await this.animalModel.find({ ownerId: ownerId.value }).exec();
        return animals.map(animal => this.toDomain(animal));
    }

    async findWithFilters(filters: AnimalFilters): Promise<Animal[]> {
        const query: any = {};

        if (filters.ownerId) {
            query.ownerId = filters.ownerId;
        }

        // Multi-species: use $in with case-insensitive regex
        if (filters.species && filters.species.length > 0) {
            query.species = { $in: filters.species.map(s => new RegExp(`^${s}$`, 'i')) };
        }

        // Multi-sex: use $in with case-insensitive regex
        if (filters.sex && filters.sex.length > 0) {
            query.sex = { $in: filters.sex.map(s => new RegExp(`^${s}$`, 'i')) };
        }

        if (filters.isActive !== undefined) {
            query.isActive = filters.isActive;
        }

        // Multiple age ranges with approximate age overlap
        if (filters.ageRanges && filters.ageRanges.length > 0) {
            const now = new Date();
            const ageOrConditions: any[] = [];

            for (const range of filters.ageRanges) {
                // birthDate-based: animal born between (now - max) and (now - min)
                const maxBirthDate = new Date(now.getFullYear(), now.getMonth() - range.min, now.getDate());
                const minBirthDate = new Date(now.getFullYear(), now.getMonth() - range.max, now.getDate());

                ageOrConditions.push({
                    birthDate: {
                        $gte: minBirthDate.toISOString(),
                        $lte: maxBirthDate.toISOString()
                    }
                });

                // approximateAge overlap: animalMin <= filterMax AND animalMax >= filterMin
                ageOrConditions.push({
                    approximateAgeMinMonths: { $lte: range.max },
                    approximateAgeMaxMonths: { $gte: range.min }
                });
            }

            // Add to the main query with $and to compose with other filters
            if (query.$and) {
                query.$and.push({ $or: ageOrConditions });
            } else {
                query.$and = [{ $or: ageOrConditions }];
            }
        }

        // Date range filter (createdAt)
        if (filters.dateFrom || filters.dateTo) {
            query.createdAt = {};
            if (filters.dateFrom) {
                query.createdAt.$gte = filters.dateFrom;
            }
            if (filters.dateTo) {
                query.createdAt.$lte = filters.dateTo;
            }
        }

        const animals = await this.animalModel.find(query).exec();
        return animals.map(animal => this.toDomain(animal));
    }

    async update(animal: Animal, previous?: Animal): Promise<boolean> {
        const { isActive, deactivationReason, deathDate, weight, profilePictureUrl: _profilePictureUrl, ...data } = animal.toPrimitives();
        // Profile pictures use their own compare-and-swap write.
        // The profile updater owns inactivation fields. Diagnosis writes can have older snapshots.
        const filter = previous ? {
            id: data.id,
            updatedAt: previous.updatedAt ?? null,
            isActive: previous.isActive === false ? false : { $ne: false },
            deactivationReason: previous.deactivationReason ?? null,
            deathDate: previous.deathDate ?? null,
            weight: previous.weight?.value ?? { $in: [null, 0] },
        } : { id: data.id };
        const fields = previous
            ? { ...data, isActive, deactivationReason, deathDate, deactivatedAt: animal.deactivatedAt }
            : data;
        const weights = this.weights;
        const weightChanged = previous && weight !== undefined && weight !== previous.weight?.value;
        const save = async (updates: typeof fields & { weight?: number }, session?: ClientSession) => {
            const query = session
                ? this.animalModel.updateOne(filter, updates, { session })
                : this.animalModel.updateOne(filter, updates);
            const result = await query.exec();
            if (previous && result.matchedCount === 0)
                throw new ConflictError('The animal changed. Reload the record before editing.');
            return result.modifiedCount > 0;
        };
        if (weightChanged && weights) {
            return this.animalModel.db.transaction(async (session) => {
                const currentWeight = await weights.profileMeasurement(data.id, weight, new Date(), session);
                return save({ ...fields, weight: currentWeight }, session);
            });
        }
        return save(weightChanged ? { ...fields, weight } : fields);
    }

    private toDomain(animal: AnimalDocument): Animal {
        return new Animal(
            new AnimalId(animal.id),
            new AnimalName(animal.name),
            new AnimalSpecies(animal.species),
            new AnimalBreed(animal.breed),
            new AnimalCode(animal.code),
            new AnimalSex(animal.sex),
            new AnimalReproductiveStatus(animal.reproductiveStatus),
            new AnimalHasChip(animal.hasChip),
            new AnimalIsAssociationMember(animal.isAssociationMember),
            new AnimalTemperament(animal.temperament),
            new AnimalDiagnosis(animal.diagnosis),
            new UserId(animal.ownerId),
            animal.birthDate ? new AnimalBirthDate(animal.birthDate) : undefined,
            animal.weight ? new AnimalWeight(animal.weight) : undefined,
            animal.colorAndMarkings ? new AnimalColorAndMarkings(animal.colorAndMarkings) : undefined,
            animal.allergies ? new AnimalAllergies(animal.allergies) : undefined,
            animal.housingType ? new AnimalHousingType(animal.housingType) : undefined,
            animal.purpose ? new AnimalPurpose(animal.purpose) : undefined,
            animal.feedingType ? new AnimalFeedingType(animal.feedingType) : undefined,
            animal.birthType ? new AnimalBirthType(animal.birthType) : undefined,
            animal.birthCondition ? new AnimalBirthCondition(animal.birthCondition) : undefined,
            animal.profilePictureUrl,
            animal.createdAt,
            animal.updatedAt,
            animal.isAdopted,
            animal.adoptionSource,
            animal.adoptionPlaceName,
            animal.identificationType,
            animal.identificationNumber,
            animal.registrationAssociations || (animal.registrationAssociation ? [animal.registrationAssociation] : undefined),
            animal.nameUpdatedAt,
            animal.nameHistory,
            animal.isActive,
            animal.unknownBirthDate,
            animal.approximateAgeMinMonths,
            animal.approximateAgeMaxMonths,
            animal.otherDiagnosis,
            animal.otherDiagnosisDetail,
            animal.deactivationReason,
            animal.deathDate,
            animal.deactivatedAt
        );
    }

}
