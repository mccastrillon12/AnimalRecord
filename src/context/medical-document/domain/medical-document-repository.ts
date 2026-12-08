import { MedicalDocument, MedicalDocumentType } from './medical-document';
import type { WeightMeasurement } from '../../animal-weight/domain/animal-weight-measurement';

export interface MedicalDocumentRepository {
  save(document: MedicalDocument): Promise<MedicalDocument>;
  findById(documentId: string): Promise<MedicalDocument | null>;
  findAcceptedByAnimalId(
    animalId: string,
    category?: MedicalDocumentType,
  ): Promise<MedicalDocument[]>;
  findActiveReplacementFor(documentId: string): Promise<MedicalDocument | null>;
  findAcceptedByGroupId(documentGroupId: string): Promise<MedicalDocument[]>;
  findActiveReplacementForGroup(
    documentGroupId: string,
  ): Promise<MedicalDocument | null>;
  update(document: MedicalDocument, expectedVersion?: number): Promise<boolean>;
  acceptWithClinicalWeight(
    document: MedicalDocument,
    expectedVersion: number,
    weight: WeightMeasurement,
  ): Promise<boolean>;
  updateManyAtomically(
    documents: Array<{
      document: MedicalDocument;
      expectedVersion: number;
    }>,
  ): Promise<boolean>;
  delete(documentId: string, expectedVersion?: number): Promise<boolean>;
}
