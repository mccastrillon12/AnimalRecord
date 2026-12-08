import {
  weightDate,
  weightMeasurement,
} from '../../animal-weight/domain/animal-weight-measurement';
import { isCivilDate } from '../../shared/domain/civil-date';
import {
  MedicalDocumentType,
  type MedicalDocumentExtraction,
} from './medical-document';

const clinicalWeight =
  /^(\d+(?:[.,]\d+)?)\s*(kg|kgs|kilogramos?|kilos?|lbs?|libras?|pounds?)\.?$/i;
const pound = /^(lbs?|libras?|pounds?)$/i;

export function clinicalWeightMeasurement(
  extraction: MedicalDocumentExtraction,
  animalCount: number,
  at: Date,
) {
  if (
    extraction.documentType !== MedicalDocumentType.ClinicalHistory ||
    animalCount !== 1
  )
    return undefined;

  const date = extraction.documentDate?.trim();
  if (!isCivilDate(date) || date > weightDate(at)) return undefined;
  const match = clinicalWeight.exec(extraction.patient?.weight?.trim() ?? '');
  if (!match) return undefined;

  const weight = Number(match[1].replace(',', '.'));
  if (!Number.isFinite(weight) || weight <= 0) return undefined;
  return weightMeasurement(
    date,
    weight,
    pound.test(match[2]) ? 'LB' : 'KG',
    at,
  );
}
