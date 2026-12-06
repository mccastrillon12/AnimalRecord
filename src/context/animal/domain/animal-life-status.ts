import { isCivilDate } from '../../shared/domain/civil-date';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';

type AnimalLifeState = {
  isActive?: boolean;
  deactivationReason?: string;
  deathDate?: string | null;
  deactivatedAt?: Date | string | null;
};

const colombianDate = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'America/Bogota',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

function deactivationCivilDate(at?: Date | string | null) {
  if (typeof at === 'string') {
    if (
      !/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:\d{2})$/.test(at) ||
      !isCivilDate(at.slice(0, 10))
    )
      return null;
    at = new Date(at);
  }
  return at instanceof Date && Number.isFinite(at.valueOf())
    ? colombianDate.format(at)
    : null;
}

export function isAnimalDeceased(animal: AnimalLifeState) {
  return (
    animal.isActive === false &&
    typeof animal.deactivationReason === 'string' &&
    animal.deactivationReason.trim().toLowerCase() ===
      'fallecimiento del paciente'
  );
}

export function animalLifeStatus(animal: AnimalLifeState) {
  if (!isAnimalDeceased(animal)) return { isAlive: true, deathDate: null };
  const deathDate = animal.deathDate ?? undefined;
  return {
    isAlive: false,
    deathDate: isCivilDate(deathDate)
      ? deathDate
      : deactivationCivilDate(animal.deactivatedAt),
  };
}

export function animalInactivation(
  next: AnimalLifeState,
  at: Date,
  previous?: AnimalLifeState,
) {
  if (next.isActive !== false) return { deathDate: null, deactivatedAt: null };
  const newlyDeceased =
    isAnimalDeceased(next) && !isAnimalDeceased(previous ?? {});
  const deactivatedAt =
    previous?.isActive === false && !newlyDeceased
      ? (previous.deactivatedAt ?? null)
      : at;
  const deathDate = animalLifeStatus({
    ...next,
    deathDate: newlyDeceased ? null : previous?.deathDate,
    deactivatedAt,
  }).deathDate;
  return { deathDate, deactivatedAt };
}

export function animalBirthCivilDate(value?: string): string | undefined {
  if (typeof value !== 'string') return undefined;
  const date = value.slice(0, 10);
  if (
    isCivilDate(date) &&
    (value === date ||
      (/^\d{4}-\d{2}-\d{2}T/.test(value) && Number.isFinite(Date.parse(value))))
  )
    return date;
}

export function assertAnimalDeathDate(animal: {
  isActive?: boolean;
  deactivationReason?: string;
  birthDate?: string;
  unknownBirthDate?: boolean;
  deathDate?: string | null;
}) {
  const { deathDate } = animal;
  if (deathDate == null) return;
  if (!isAnimalDeceased(animal))
    throw new InvalidArgumentError('deathDate requires a deceased animal');
  if (!isCivilDate(deathDate))
    throw new InvalidArgumentError('deathDate must be a valid YYYY-MM-DD date');
  const birthDate = animal.unknownBirthDate
    ? undefined
    : animalBirthCivilDate(animal.birthDate);
  if (birthDate && deathDate < birthDate)
    throw new InvalidArgumentError('deathDate cannot be before birthDate');
}
