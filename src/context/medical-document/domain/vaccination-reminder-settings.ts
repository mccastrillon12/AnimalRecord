import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import type {
  ExtractedVaccination,
  MedicalDocumentAssignment,
} from './medical-document';

export type VaccinationReminderSelection = {
  animalId: string;
  vaccinationId: string;
  daysBefore: number[];
  enabled: boolean;
};

export type VaccinationReminderSettings = VaccinationReminderSelection & {
  nextDoseDate: string;
};

export function isCivilDate(value: string | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value + 'T00:00:00.000Z');
  return (
    Number.isFinite(parsed.getTime()) &&
    parsed.toISOString().slice(0, 10) === value
  );
}

const dayMs = 86_400_000;
const colombiaOffsetMs = 5 * 3_600_000;

export function vaccinationNoticeDay(at: Date): string | undefined {
  const local = new Date(at.getTime() - colombiaOffsetMs);
  return local.getUTCHours() >= 9
    ? local.toISOString().slice(0, 10)
    : undefined;
}

export function vaccinationIntervalDay(
  nextDoseDate: string,
  daysBefore: number,
) {
  if (
    !isCivilDate(nextDoseDate) ||
    !Number.isSafeInteger(daysBefore) ||
    daysBefore < 0
  )
    return undefined;
  const localDate = new Date(
    Date.parse(nextDoseDate + 'T00:00:00.000Z') - daysBefore * dayMs,
  );
  if (!Number.isFinite(localDate.getTime()) || localDate.getUTCFullYear() < 1)
    return undefined;
  return localDate.toISOString().slice(0, 10);
}

export function vaccinationReminderDueDays(
  settings: readonly VaccinationReminderSettings[],
) {
  const days = new Set<string>();
  for (const reminder of settings) {
    if (!reminder.enabled) continue;
    for (const interval of reminder.daysBefore) {
      const day = vaccinationIntervalDay(reminder.nextDoseDate, interval);
      if (day) days.add(day);
    }
  }
  return [...days].sort();
}

export function prepareVaccinationReminders(
  selections: readonly VaccinationReminderSelection[],
  vaccinations: readonly ExtractedVaccination[],
  assignments: readonly MedicalDocumentAssignment[],
): Map<string, VaccinationReminderSettings[]> {
  const settingsByAnimal = new Map<string, VaccinationReminderSettings[]>();
  const vaccinationsById = new Map(
    vaccinations.map((vaccine) => [vaccine.id, vaccine]),
  );
  const assignmentsByAnimal = new Map(
    assignments.map((assignment) => [
      assignment.animalId,
      new Set(assignment.extractedItemIds),
    ]),
  );
  for (const selection of selections) {
    const { animalId, vaccinationId, daysBefore, enabled } = selection;
    const nextDoseDate = vaccinationsById.get(vaccinationId)?.nextDoseDate;
    if (
      !assignmentsByAnimal.get(animalId)?.has(vaccinationId) ||
      !vaccinationsById.has(vaccinationId)
    )
      throw new InvalidArgumentError(
        'The reminder must reference a vaccine assigned to the animal',
      );
    if (!isCivilDate(nextDoseDate))
      throw new InvalidArgumentError(
        'A vaccination reminder requires a valid nextDoseDate in YYYY-MM-DD format',
      );
    if (
      !daysBefore.length ||
      daysBefore.some((days) => !Number.isSafeInteger(days) || days < 0)
    )
      throw new InvalidArgumentError(
        'Select non-negative whole days for each vaccination reminder',
      );

    const settings = settingsByAnimal.get(animalId) ?? [];
    if (settings.some((entry) => entry.vaccinationId === vaccinationId))
      throw new InvalidArgumentError(
        'Each vaccine can have one reminder configuration per animal',
      );
    settings.push({
      animalId,
      vaccinationId,
      nextDoseDate,
      daysBefore: [...new Set(daysBefore)].sort((left, right) => right - left),
      enabled,
    });
    settingsByAnimal.set(animalId, settings);
  }
  return settingsByAnimal;
}
