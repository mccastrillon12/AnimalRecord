import { Injectable, Optional } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { CatalogsRepository } from '../../../domain/catalogs-repository';
import {
  DEWORMING_TYPES,
  type DewormingProductType,
  type DewormingType,
} from '../../../domain/deworming-product-type';
import {
  AnimalTransferReason,
  AnimalTransferReasonCode,
  AnimalTransferRejectionReason,
  AnimalTransferRejectionReasonCode,
} from '../../../domain/animal-transfer-reason';
import {
  Species,
  Breed,
  HousingType,
  AnimalPurpose,
  Temperament,
  AdoptionSource,
  IdentificationType,
  RegistrationAssociation,
  DeactivationReason,
} from '../../../domain/catalogs';
import {
  SpeciesDocument,
  BreedDocument,
  HousingTypeDocument,
  AnimalPurposeDocument,
  TemperamentDocument,
  AdoptionSourceDocument,
  IdentificationTypeDocument,
  RegistrationAssociationDocument,
  DeactivationReasonDocument,
  SpeciesEntity,
  BreedEntity,
  HousingTypeEntity,
  AnimalPurposeEntity,
  TemperamentEntity,
  AdoptionSourceEntity,
  IdentificationTypeEntity,
  RegistrationAssociationEntity,
  DeactivationReasonEntity,
  AnimalTransferReasonEntity,
  AnimalTransferReasonDocument,
  AnimalTransferRejectionReasonEntity,
  AnimalTransferRejectionReasonDocument,
  DewormingProductTypeEntity,
} from './catalogs.schema';

@Injectable()
export class MongoCatalogsRepository implements CatalogsRepository {
  constructor(
    @InjectModel(SpeciesEntity.name)
    private readonly speciesModel: Model<SpeciesDocument>,
    @InjectModel(BreedEntity.name)
    private readonly breedModel: Model<BreedDocument>,
    @InjectModel(HousingTypeEntity.name)
    private readonly housingTypeModel: Model<HousingTypeDocument>,
    @InjectModel(AnimalPurposeEntity.name)
    private readonly animalPurposeModel: Model<AnimalPurposeDocument>,
    @InjectModel(TemperamentEntity.name)
    private readonly temperamentModel: Model<TemperamentDocument>,
    @InjectModel(AdoptionSourceEntity.name)
    private readonly adoptionSourceModel: Model<AdoptionSourceDocument>,
    @InjectModel(IdentificationTypeEntity.name)
    private readonly identificationTypeModel: Model<IdentificationTypeDocument>,
    @InjectModel(RegistrationAssociationEntity.name)
    private readonly registrationAssociationModel: Model<RegistrationAssociationDocument>,
    @InjectModel(DeactivationReasonEntity.name)
    private readonly deactivationReasonModel: Model<DeactivationReasonDocument>,
    @InjectModel(AnimalTransferReasonEntity.name)
    private readonly transferReasonModel: Model<AnimalTransferReasonDocument>,
    @Optional()
    @InjectModel(AnimalTransferRejectionReasonEntity.name)
    private readonly rejectionReasonModel?: Model<AnimalTransferRejectionReasonDocument>,
    @Optional()
    @InjectModel(DewormingProductTypeEntity.name)
    private readonly dewormingProductTypeModel?: Model<DewormingProductTypeEntity>,
  ) {}

  private dewormingProductTypesModel() {
    if (!this.dewormingProductTypeModel)
      throw new Error('Deworming product type model is not configured');
    return this.dewormingProductTypeModel;
  }

  async seedDewormingProductType({ id: _id, ...fields }: DewormingProductType) {
    await this.dewormingProductTypesModel()
      .updateOne({ _id }, { $set: fields }, { upsert: true })
      .exec();
  }

  async findDewormingProductTypes(
    type?: DewormingType,
  ): Promise<DewormingProductType[]> {
    const rows = await this.dewormingProductTypesModel()
      .find({ isActive: { $ne: false }, ...(type && { type }) })
      .sort({ sortOrder: 1, code: 1 })
      .lean()
      .exec();
    const ordered = type
      ? rows
      : DEWORMING_TYPES.flatMap((group) =>
          rows.filter((row) => row.type === group),
        );
    return ordered.map(({ _id, type, code, name, sortOrder }) => ({
      id: _id,
      type,
      code,
      name,
      sortOrder,
    }));
  }

  async findDewormingProductType(
    id: string,
    type: DewormingType,
  ): Promise<DewormingProductType | null> {
    const row = await this.dewormingProductTypesModel()
      .findOne({ _id: id, type, isActive: { $ne: false } })
      .lean()
      .exec();
    return row
      ? {
          id: row._id,
          type: row.type,
          code: row.code,
          name: row.name,
          sortOrder: row.sortOrder,
        }
      : null;
  }

  async seedAnimalTransferRejectionReason(
    reason: AnimalTransferRejectionReason,
  ): Promise<void> {
    const { id, ...fields } = reason;
    if (!this.rejectionReasonModel)
      throw new Error('Rejection reason model is not configured');
    try {
      await this.rejectionReasonModel
        .updateOne(
          { code: reason.code },
          { $setOnInsert: { _id: id, ...fields } },
          { upsert: true },
        )
        .exec();
    } catch (error: unknown) {
      if (
        !error ||
        typeof error !== 'object' ||
        !('code' in error) ||
        error.code !== 11000 ||
        !(await this.rejectionReasonModel.exists({ code: reason.code }).exec())
      )
        throw error;
    }
  }

  async findAnimalTransferRejectionReasons(): Promise<
    AnimalTransferRejectionReason[]
  > {
    if (!this.rejectionReasonModel)
      throw new Error('Rejection reason model is not configured');
    const rows = await this.rejectionReasonModel
      .find({ isActive: true })
      .sort({ sortOrder: 1, code: 1 })
      .lean()
      .exec();
    return rows.map((row) => ({
      id: row._id,
      code: row.code as AnimalTransferRejectionReasonCode,
      name: row.name,
      sortOrder: row.sortOrder,
      isActive: row.isActive,
    }));
  }

  async seedAnimalTransferReason(reason: AnimalTransferReason): Promise<void> {
    const { id, ...fields } = reason;
    try {
      await this.transferReasonModel
        .updateOne(
          { code: reason.code },
          { $setOnInsert: { _id: id, ...fields } },
          { upsert: true },
        )
        .exec();
    } catch (error: unknown) {
      // Concurrent startup may have inserted the same uniquely keyed reason.
      if (
        typeof error !== 'object' ||
        error === null ||
        !('code' in error) ||
        error.code !== 11000 ||
        !(await this.transferReasonModel.exists({ code: reason.code }).exec())
      )
        throw error;
    }
  }

  async findAnimalTransferReasons(): Promise<AnimalTransferReason[]> {
    const entities = await this.transferReasonModel
      .find({ isActive: true })
      .sort({ sortOrder: 1, code: 1 })
      .lean()
      .exec();
    return entities.map((entity) => ({
      id: entity._id,
      code: entity.code as AnimalTransferReasonCode,
      name: entity.name,
      sortOrder: entity.sortOrder,
      isActive: entity.isActive,
    }));
  }

  async findAnimalTransferReasonByCode(
    code: AnimalTransferReasonCode,
  ): Promise<AnimalTransferReason | null> {
    const entity = await this.transferReasonModel
      .findOne({ code, isActive: true })
      .lean()
      .exec();
    return entity
      ? {
          id: entity._id,
          code: entity.code as AnimalTransferReasonCode,
          name: entity.name,
          sortOrder: entity.sortOrder,
          isActive: entity.isActive,
        }
      : null;
  }

  // --- Species ---
  async saveSpecies(species: Species): Promise<void> {
    await this.speciesModel
      .updateOne(
        { _id: species.id },
        { $set: { name: species.name } },
        { upsert: true },
      )
      .exec();
  }

  async findSpeciesByName(name: string): Promise<Species | null> {
    const entity = await this.speciesModel.findOne({ name }).exec();
    return entity ? new Species(entity._id, entity.name) : null;
  }

  async findAllSpecies(): Promise<Species[]> {
    const entities = await this.speciesModel.find().exec();
    return entities.map((e) => new Species(e._id, e.name));
  }

  // --- Breed ---
  async saveBreed(breed: Breed): Promise<void> {
    await this.breedModel
      .updateOne(
        { _id: breed.id },
        {
          $set: {
            name: breed.name,
            speciesId: breed.speciesId,
            purposeIds: breed.purposeIds,
          },
        },
        { upsert: true },
      )
      .exec();
  }

  async findBreedByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<Breed | null> {
    const entity = await this.breedModel.findOne({ name, speciesId }).exec();
    return entity
      ? new Breed(entity._id, entity.name, entity.speciesId, entity.purposeIds)
      : null;
  }

  async findBreedsBySpecies(
    speciesId: string,
    purposeId?: string,
  ): Promise<Breed[]> {
    const filter: { speciesId: string; purposeIds?: string } = { speciesId };
    if (purposeId) {
      filter.purposeIds = purposeId;
    }
    const entities = await this.breedModel.find(filter).exec();
    return entities.map(
      (e) => new Breed(e._id, e.name, e.speciesId, e.purposeIds),
    );
  }

  // --- HousingType ---
  async saveHousingType(housingType: HousingType): Promise<void> {
    await this.housingTypeModel
      .updateOne(
        { _id: housingType.id },
        { $set: { name: housingType.name, speciesId: housingType.speciesId } },
        { upsert: true },
      )
      .exec();
  }

  async findHousingTypeByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<HousingType | null> {
    const entity = await this.housingTypeModel
      .findOne({ name, speciesId })
      .exec();
    return entity
      ? new HousingType(entity._id, entity.name, entity.speciesId)
      : null;
  }

  async findAllHousingTypes(speciesId?: string): Promise<HousingType[]> {
    const filter = speciesId ? { speciesId } : {};
    const entities = await this.housingTypeModel.find(filter).exec();
    return entities.map((e) => new HousingType(e._id, e.name, e.speciesId));
  }

  // --- AnimalPurpose ---
  async saveAnimalPurpose(purpose: AnimalPurpose): Promise<void> {
    await this.animalPurposeModel
      .updateOne(
        { _id: purpose.id },
        { $set: { name: purpose.name, speciesId: purpose.speciesId } },
        { upsert: true },
      )
      .exec();
  }

  async findAnimalPurposeByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<AnimalPurpose | null> {
    const entity = await this.animalPurposeModel
      .findOne({ name, speciesId })
      .exec();
    return entity
      ? new AnimalPurpose(entity._id, entity.name, entity.speciesId)
      : null;
  }

  async findAllAnimalPurposes(speciesId?: string): Promise<AnimalPurpose[]> {
    const filter = speciesId ? { speciesId } : {};
    const entities = await this.animalPurposeModel.find(filter).exec();
    return entities.map((e) => new AnimalPurpose(e._id, e.name, e.speciesId));
  }

  // --- Temperament ---
  async saveTemperament(temperament: Temperament): Promise<void> {
    await this.temperamentModel
      .updateOne(
        { _id: temperament.id },
        { $set: { name: temperament.name, speciesId: temperament.speciesId } },
        { upsert: true },
      )
      .exec();
  }

  async findTemperamentByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<Temperament | null> {
    const entity = await this.temperamentModel
      .findOne({ name, speciesId })
      .exec();
    return entity
      ? new Temperament(entity._id, entity.name, entity.speciesId)
      : null;
  }

  async findAllTemperaments(speciesId?: string): Promise<Temperament[]> {
    const filter = speciesId ? { speciesId } : {};
    const entities = await this.temperamentModel.find(filter).exec();
    return entities.map((e) => new Temperament(e._id, e.name, e.speciesId));
  }

  // --- AdoptionSource ---
  async saveAdoptionSource(source: AdoptionSource): Promise<void> {
    await this.adoptionSourceModel
      .updateOne(
        { _id: source.id },
        { $set: { name: source.name } },
        { upsert: true },
      )
      .exec();
  }

  async findAdoptionSourceByName(name: string): Promise<AdoptionSource | null> {
    const entity = await this.adoptionSourceModel.findOne({ name }).exec();
    return entity ? new AdoptionSource(entity._id, entity.name) : null;
  }

  async findAllAdoptionSources(): Promise<AdoptionSource[]> {
    const entities = await this.adoptionSourceModel.find().exec();
    return entities.map((e) => new AdoptionSource(e._id, e.name));
  }

  // --- IdentificationType ---
  async saveIdentificationType(idType: IdentificationType): Promise<void> {
    await this.identificationTypeModel
      .updateOne(
        { _id: idType.id },
        { $set: { name: idType.name, speciesId: idType.speciesId } },
        { upsert: true },
      )
      .exec();
  }

  async findIdentificationTypeByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<IdentificationType | null> {
    const entity = await this.identificationTypeModel
      .findOne({ name, speciesId })
      .exec();
    return entity
      ? new IdentificationType(entity._id, entity.name, entity.speciesId)
      : null;
  }

  async findAllIdentificationTypes(
    speciesId?: string,
  ): Promise<IdentificationType[]> {
    const filter = speciesId ? { speciesId } : {};
    const entities = await this.identificationTypeModel.find(filter).exec();
    return entities.map(
      (e) => new IdentificationType(e._id, e.name, e.speciesId),
    );
  }

  // --- RegistrationAssociation ---
  async saveRegistrationAssociation(
    assoc: RegistrationAssociation,
  ): Promise<void> {
    await this.registrationAssociationModel
      .updateOne(
        { _id: assoc.id },
        { $set: { name: assoc.name, speciesId: assoc.speciesId } },
        { upsert: true },
      )
      .exec();
  }

  async findRegistrationAssociationByNameAndSpecies(
    name: string,
    speciesId: string,
  ): Promise<RegistrationAssociation | null> {
    const entity = await this.registrationAssociationModel
      .findOne({ name, speciesId })
      .exec();
    return entity
      ? new RegistrationAssociation(entity._id, entity.name, entity.speciesId)
      : null;
  }

  async findAllRegistrationAssociations(
    speciesId?: string,
  ): Promise<RegistrationAssociation[]> {
    const filter = speciesId ? { speciesId } : {};
    const entities = await this.registrationAssociationModel
      .find(filter)
      .exec();
    return entities.map(
      (e) => new RegistrationAssociation(e._id, e.name, e.speciesId),
    );
  }

  // --- DeactivationReason ---
  async saveDeactivationReason(reason: DeactivationReason): Promise<void> {
    await this.deactivationReasonModel
      .updateOne(
        { _id: reason.id },
        { $set: { name: reason.name } },
        { upsert: true },
      )
      .exec();
  }

  async findDeactivationReasonByName(
    name: string,
  ): Promise<DeactivationReason | null> {
    const entity = await this.deactivationReasonModel.findOne({ name }).exec();
    return entity ? new DeactivationReason(entity._id, entity.name) : null;
  }

  async findAllDeactivationReasons(): Promise<DeactivationReason[]> {
    const entities = await this.deactivationReasonModel.find().exec();
    return entities.map((e) => new DeactivationReason(e._id, e.name));
  }
}
