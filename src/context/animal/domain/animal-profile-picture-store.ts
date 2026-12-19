export const ANIMAL_PROFILE_PICTURE_STORE = Symbol('AnimalProfilePictureStore');

export type AnimalProfilePictureChange = {
  animalId: string;
  ownerId: string;
  previousUrl?: string;
  nextUrl?: string;
};

export interface AnimalProfilePictureStore {
  change(input: AnimalProfilePictureChange): Promise<boolean>;
}
