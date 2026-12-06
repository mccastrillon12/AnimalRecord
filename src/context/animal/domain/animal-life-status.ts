import { isCivilDate } from '../../shared/domain/civil-date';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';

type AnimalLifeState = {
  isActive?: boolean;
  deactivationReason?: string;
  deathDate?: string | null;
};

export function isAnimalDeceased(animal: AnimalLifeState) {
  return (
    animal.isActive === false &&
    typeof animal.deactivationReason === 'string' &&
    animal.deactivationReason.trim().toLowerCase() ===
      'fallecimiento del paciente'
  );
}

export function animalLifeStatus(animal: AnimalLifeState) {
  const isAlive = !isAnimalDeceased(animal);
  const deathDate = animal.deathDate ?? undefined;
  return {
    isAlive,
    deathDate: !isAlive && isCivilDate(deathDate) ? deathDate : null,
  };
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
