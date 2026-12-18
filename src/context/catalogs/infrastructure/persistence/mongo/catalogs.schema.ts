import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import {
  DEWORMING_TYPES,
  type DewormingType,
} from '../../../domain/deworming-product-type';
import { Document } from 'mongoose';

export type SpeciesDocument = SpeciesEntity & Document;
export type BreedDocument = BreedEntity & Document;
export type HousingTypeDocument = HousingTypeEntity & Document;
export type AnimalPurposeDocument = AnimalPurposeEntity & Document;
export type TemperamentDocument = TemperamentEntity & Document;
export type AdoptionSourceDocument = AdoptionSourceEntity & Document;
export type IdentificationTypeDocument = IdentificationTypeEntity & Document;
export type RegistrationAssociationDocument = RegistrationAssociationEntity &
  Document;
export type DeactivationReasonDocument = DeactivationReasonEntity & Document;

@Schema({ collection: 'species' })
export class SpeciesEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;
}

@Schema({ collection: 'breeds' })
export class BreedEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;

  @Prop({ type: [String], default: undefined })
  purposeIds?: string[];
}

@Schema({ collection: 'housing_types' })
export class HousingTypeEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;
}

@Schema({ collection: 'animal_purposes' })
export class AnimalPurposeEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;
}

@Schema({ collection: 'temperaments' })
export class TemperamentEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;
}

@Schema({ collection: 'adoption_sources' })
export class AdoptionSourceEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;
}

@Schema({ collection: 'identification_types' })
export class IdentificationTypeEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;
}

@Schema({ collection: 'registration_associations' })
export class RegistrationAssociationEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true, index: true })
  speciesId: string;
}

export const SpeciesSchema = SchemaFactory.createForClass(SpeciesEntity);
export const BreedSchema = SchemaFactory.createForClass(BreedEntity);
export const HousingTypeSchema =
  SchemaFactory.createForClass(HousingTypeEntity);
export const AnimalPurposeSchema =
  SchemaFactory.createForClass(AnimalPurposeEntity);
export const TemperamentSchema =
  SchemaFactory.createForClass(TemperamentEntity);
export const AdoptionSourceSchema =
  SchemaFactory.createForClass(AdoptionSourceEntity);
export const IdentificationTypeSchema = SchemaFactory.createForClass(
  IdentificationTypeEntity,
);
export const RegistrationAssociationSchema = SchemaFactory.createForClass(
  RegistrationAssociationEntity,
);

@Schema({ collection: 'deactivation_reasons' })
export class DeactivationReasonEntity {
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true })
  name: string;
}

export const DeactivationReasonSchema = SchemaFactory.createForClass(
  DeactivationReasonEntity,
);

@Schema({ collection: 'animal_transfer_reasons' })
export class AnimalTransferReasonEntity {
  @Prop()
  transferRequestRevision?: number;
  @Prop({ required: true })
  _id: string;

  @Prop({ required: true, unique: true })
  code: string;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  sortOrder: number;

  @Prop({ required: true, default: true })
  isActive: boolean;
}

export type AnimalTransferReasonDocument = AnimalTransferReasonEntity &
  Document;
export const AnimalTransferReasonSchema = SchemaFactory.createForClass(
  AnimalTransferReasonEntity,
);

@Schema({ collection: 'animal_transfer_rejection_reasons' })
export class AnimalTransferRejectionReasonEntity extends AnimalTransferReasonEntity {}
export type AnimalTransferRejectionReasonDocument =
  AnimalTransferRejectionReasonEntity & Document;
export const AnimalTransferRejectionReasonSchema = SchemaFactory.createForClass(
  AnimalTransferRejectionReasonEntity,
);

@Schema({ collection: 'deworming_product_types' })
export class DewormingProductTypeEntity {
  @Prop({ required: true }) _id: string;
  @Prop({ required: true, type: String, enum: DEWORMING_TYPES })
  type: DewormingType;
  @Prop({ required: true }) code: string;
  @Prop({ required: true }) name: string;
  @Prop({ required: true }) sortOrder: number;
  @Prop({ type: Boolean, default: true }) isActive?: boolean;
}

export const DewormingProductTypeSchema = SchemaFactory.createForClass(
  DewormingProductTypeEntity,
);
DewormingProductTypeSchema.index({ type: 1, code: 1 }, { unique: true });
