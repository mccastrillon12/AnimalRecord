import { isCivilDate } from '../../shared/domain/civil-date';
import {
  MedicalDocumentStatus,
  MedicalDocumentType,
  type MedicalDocumentPrimitiveType,
} from '../../medical-document/domain/medical-document';
import { calendarFields } from './calendar-event';
import { v5 as uuidV5 } from 'uuid';

export type CalendarDoseSource =
  | {
      type: 'VACCINATION';
      documentId: string;
      vaccinationId: string;
      animalId: string;
    }
  | { type: 'DEWORMING'; recordId: string; animalId: string };

export type CalendarDose = {
  source: CalendarDoseSource;
  date: string;
  enabled: boolean;
  daysBefore: number[];
  applicationKey?: string;
};

export function vaccinationDoses(
  card: MedicalDocumentPrimitiveType,
): CalendarDose[] {
  if (
    card.status !== MedicalDocumentStatus.Accepted ||
    card.finalCategory !== MedicalDocumentType.VaccinationCard
  )
    return [];
  const doses: CalendarDose[] = [];
  for (const { animalId, extractedItemIds } of card.assignments ?? []) {
    if (!card.animalIds.includes(animalId)) continue;
    for (const vaccine of card.validatedExtraction?.vaccinations ?? []) {
      if (
        !extractedItemIds.includes(vaccine.id) ||
        !isCivilDate(vaccine.nextDoseDate)
      )
        continue;
      const settings = card.vaccinationReminders?.find(
        (entry) =>
          entry.animalId === animalId &&
          entry.vaccinationId === vaccine.id &&
          entry.nextDoseDate === vaccine.nextDoseDate,
      );
      doses.push({
        source: {
          type: 'VACCINATION',
          animalId,
          documentId: card.id,
          vaccinationId: vaccine.id,
        },
        date: vaccine.nextDoseDate,
        ...(isCivilDate(vaccine.applicationDate) && {
          applicationKey: JSON.stringify([
            vaccine.name,
            vaccine.applicationDate,
          ]),
        }),
        enabled: settings?.enabled ?? false,
        daysBefore: settings?.daysBefore ?? [],
      });
    }
  }
  return doses;
}

export function previousDoseNoticeId(
  source: CalendarDoseSource,
  date: string,
  day: string,
  daysBefore: number,
) {
  const key =
    source.type === 'VACCINATION'
      ? [
          'vaccination-reminder',
          source.animalId,
          source.documentId,
          source.vaccinationId,
          date,
          daysBefore,
        ]
      : ['deworming-reminder', source.recordId, date, day];
  return uuidV5(JSON.stringify(key), uuidV5.URL);
}

export function doseFields(dose: CalendarDose, animalName: string) {
  const title =
    dose.source.type === 'VACCINATION'
      ? 'Próxima vacuna'
      : 'Próxima desparasitación';
  const next = new Date(dose.date + 'T00:00:00Z');
  next.setUTCDate(next.getUTCDate() + 1);
  const fields = calendarFields({
    name: `${title} — ${animalName}`,
    allDay: true,
    startDate: dose.date,
    endDate: next.toISOString().slice(0, 10),
  });
  return {
    ...fields,
    reminder: { enabled: dose.enabled, daysBefore: dose.daysBefore },
  };
}
