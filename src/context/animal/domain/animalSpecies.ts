import { StringValueObject } from '../../shared/domain/value-object/StringValueObject';

export enum AnimalSpeciesEnum {
  DOG = 'DOG',
  CAT = 'CAT',
  BOVINE = 'BOVINE',
  EQUINE = 'EQUINE',
  PERRO = 'PERRO',
  GATO = 'GATO',
  BOVINO = 'BOVINO',
  EQUINO = 'EQUINO',
}

export function canonicalAnimalSpecies(value?: string | null) {
  switch (value) {
    case AnimalSpeciesEnum.DOG:
    case AnimalSpeciesEnum.PERRO:
      return AnimalSpeciesEnum.DOG;
    case AnimalSpeciesEnum.CAT:
    case AnimalSpeciesEnum.GATO:
      return AnimalSpeciesEnum.CAT;
    case AnimalSpeciesEnum.BOVINE:
    case AnimalSpeciesEnum.BOVINO:
      return AnimalSpeciesEnum.BOVINE;
    case AnimalSpeciesEnum.EQUINE:
    case AnimalSpeciesEnum.EQUINO:
      return AnimalSpeciesEnum.EQUINE;
    default:
      return null;
  }
}

export class AnimalSpecies extends StringValueObject {
  constructor(value: string) {
    super(value);
    this.ensureIsValidSpecies(value);
  }

  private ensureIsValidSpecies(value: string): void {
    const validSpecies = Object.values(AnimalSpeciesEnum);
    if (!validSpecies.includes(value as AnimalSpeciesEnum)) {
      throw new Error(
        `Invalid species: ${value}. Allowed values: ${validSpecies.join(', ')}`,
      );
    }
  }
}
