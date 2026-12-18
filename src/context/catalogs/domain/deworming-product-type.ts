import { v5 as uuidV5 } from 'uuid';

export const DEWORMING_TYPES = ['INTERNAL', 'EXTERNAL', 'MIXED'] as const;
export type DewormingType = (typeof DEWORMING_TYPES)[number];

export type DewormingProductType = {
  id: string;
  type: DewormingType;
  code: string;
  name: string;
  sortOrder: number;
};

const options: Record<DewormingType, readonly (readonly [string, string])[]> = {
  INTERNAL: [
    ['TABLET', 'Tableta o comprimido'],
    ['CHEWABLE_TABLET', 'Tableta masticable'],
    ['ORAL_SUSPENSION', 'Suspensión oral'],
    ['ORAL_PASTE', 'Pasta oral'],
    ['INJECTABLE', 'Inyectable'],
  ],
  EXTERNAL: [
    ['PIPETTE', 'Pipeta'],
    ['CHEWABLE_TABLET', 'Tableta masticable'],
    ['COLLAR', 'Collar antiparasitario'],
    ['SPRAY', 'Spray'],
    ['SHAMPOO', 'Champú antiparasitario'],
  ],
  MIXED: [
    ['TABLET', 'Tableta'],
    ['CHEWABLE_TABLET', 'Tableta masticable'],
    ['PIPETTE', 'Pipeta'],
    ['TOPICAL_SOLUTION', 'Solución tópica'],
    ['INJECTABLE_SOLUTION', 'Solución inyectable'],
  ],
};

export const INITIAL_DEWORMING_PRODUCT_TYPES: readonly DewormingProductType[] =
  DEWORMING_TYPES.flatMap((type) =>
    options[type].map(([code, name], index) => ({
      id: uuidV5(
        `animalrecord:deworming-product-type:${type}:${code}`,
        uuidV5.URL,
      ),
      type,
      code,
      name,
      sortOrder: index + 1,
    })),
  );
