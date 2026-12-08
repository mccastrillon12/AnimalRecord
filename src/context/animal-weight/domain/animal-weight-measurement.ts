import { isCivilDate } from '../../shared/domain/civil-date';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';

export const WEIGHT_UNITS = ['KG', 'LB'] as const;
export type WeightUnit = (typeof WEIGHT_UNITS)[number];

export type WeightMeasurement = {
  date: string;
  weightKg: number;
};

const bogotaDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function weightDate(at: Date) {
  return bogotaDate.format(at);
}

export function weightMeasurement(
  date: string,
  weight: number,
  unit: WeightUnit,
  at: Date,
): WeightMeasurement {
  if (!isCivilDate(date) || date > weightDate(at))
    throw new InvalidArgumentError('Weight requires a valid date up to today');
  const weightKg = unit === 'LB' ? weight * 0.45359237 : weight;
  if (!Number.isFinite(weightKg) || weightKg <= 0)
    throw new InvalidArgumentError('Weight must be greater than zero');
  return { date, weightKg };
}
