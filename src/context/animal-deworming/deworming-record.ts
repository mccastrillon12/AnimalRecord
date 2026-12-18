import { createHash } from 'node:crypto';
import { isCivilDate } from '../shared/domain/civil-date';
import { InvalidArgumentError } from '../shared/domain/errors/InvalidArgumentError';
import {
  weightDate,
  weightMeasurement,
  type WeightUnit,
} from '../animal-weight/domain/animal-weight-measurement';
import type { ManualRelativePhoto } from '../animal-genealogy/domain/manual-relative-photo';
import { vaccinationIntervalDay } from '../medical-document/domain/vaccination-reminder-settings';
import type {
  DewormingProductType,
  DewormingType,
} from '../catalogs/domain/deworming-product-type';

export const DEWORMING_REMINDER_DAYS = [7, 1, 0] as const;
export const DEWORMING_LABEL_LIMIT = 1024 * 1024;

export type DewormingInput = {
  appliedOn: string;
  type: DewormingType;
  brand: string;
  dose: string;
  manufacturer?: string | null;
  notes?: string | null;
  weight?: number | null;
  weightUnit?: WeightUnit | null;
  nextDoseDate?: string | null;
  reminderDays?: number[];
};

export function dewormingFields(input: DewormingInput, now: Date) {
  const { appliedOn, type } = input;
  if (!isCivilDate(appliedOn) || appliedOn > weightDate(now))
    throw new InvalidArgumentError(
      'Application requires a valid date up to today',
    );
  const brand = input.brand.trim();
  const dose = input.dose.trim();
  if (!brand || !dose)
    throw new InvalidArgumentError('Brand and dose are required');
  const nextDoseDate = input.nextDoseDate ?? null;
  if (
    nextDoseDate !== null &&
    (!isCivilDate(nextDoseDate) || nextDoseDate <= appliedOn)
  )
    throw new InvalidArgumentError(
      'Next dose must be after the application date',
    );
  const reminderDays = DEWORMING_REMINDER_DAYS.filter((days) =>
    input.reminderDays?.includes(days),
  );
  if (reminderDays.length && nextDoseDate === null)
    throw new InvalidArgumentError('A reminder requires the next dose date');
  let weightKg: number | null = null;
  if (input.weight != null) {
    if (input.weightUnit == null)
      throw new InvalidArgumentError('Weight requires a unit');
    weightKg = weightMeasurement(
      appliedOn,
      input.weight,
      input.weightUnit,
      now,
    ).weightKg;
  }
  return {
    appliedOn,
    type,
    brand,
    manufacturer: input.manufacturer?.trim() || null,
    dose,
    notes: input.notes?.trim() || null,
    weightKg,
    nextDoseDate,
    reminderDays,
    dueDays: nextDoseDate
      ? reminderDays.flatMap(
          (days) => vaccinationIntervalDay(nextDoseDate, days) ?? [],
        )
      : [],
  };
}

export type DewormingFields = ReturnType<typeof dewormingFields> & {
  productType?: Pick<DewormingProductType, 'id' | 'name'>;
};
export type DewormingLabel = ManualRelativePhoto;
export type LabelInput = {
  buffer: Buffer;
  contentType: 'image/png' | 'image/jpeg';
  checksum: string;
};

export function readDewormingLabel(file?: {
  buffer: Buffer;
  mimetype: string;
}): LabelInput | undefined {
  if (!file) return undefined;
  const { buffer, mimetype } = file;
  if (!buffer || buffer.length < 1 || buffer.length > DEWORMING_LABEL_LIMIT)
    throw new InvalidArgumentError('The label must be at most 1 MB');
  const png = buffer
    .subarray(0, 8)
    .equals(Buffer.from('89504e470d0a1a0a', 'hex'));
  const jpeg = buffer.subarray(0, 3).equals(Buffer.from('ffd8ff', 'hex'));
  if (
    !((png && mimetype === 'image/png') || (jpeg && mimetype === 'image/jpeg'))
  )
    throw new InvalidArgumentError('The label must be a PNG or JPEG image');
  return {
    buffer,
    contentType: mimetype,
    checksum: createHash('sha256').update(buffer).digest('base64'),
  };
}

export function dewormingLabelKey(
  animalId: string,
  id: string,
  label: DewormingLabel,
  archiveId?: string,
) {
  const archive = archiveId ? `ownership-archives/${archiveId}/` : '';
  const extension = label.contentType === 'image/png' ? 'png' : 'jpg';
  return `users/${label.ownerId}/animals/${animalId}/${archive}desparasitacion/${id}/${label.revision}/etiqueta.${extension}`;
}
