import { Inject, Injectable } from '@nestjs/common';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranchStore,
} from '../domain/family-branch';
import {
  MANUAL_RELATIVE_STORE,
  type ManualRelativeStore,
} from '../domain/manual-relative';
import {
  MANUAL_PHOTO_STORAGE,
  manualPhotoKey,
  type ManualPhotoStorage,
} from '../domain/manual-relative-photo';
import {
  REGISTERED_GENEALOGY,
  type RegisteredGenealogyStore,
} from '../domain/registered-genealogy';
import { manualRelativeView } from './animal-genealogy';

@Injectable()
export class ManualRelativeDetails {
  constructor(
    private readonly access: AnimalAccessPolicy,
    @Inject(FAMILY_BRANCH_STORE) private readonly branches: FamilyBranchStore,
    @Inject(MANUAL_RELATIVE_STORE)
    private readonly relatives: ManualRelativeStore,
    @Inject(MANUAL_PHOTO_STORAGE) private readonly storage: ManualPhotoStorage,
    @Inject(REGISTERED_GENEALOGY)
    private readonly registered: RegisteredGenealogyStore,
  ) {}

  async read(
    actor: string,
    animalId: string,
    relativeId: string,
    familyBranchId?: string,
    authorizeConnectedPath?: () => Promise<unknown>,
  ) {
    const authorize =
      authorizeConnectedPath ??
      (() => this.access.findOwnedAnimal(animalId, actor));
    const resolve = async () => {
      await authorize();
      let origin = animalId;
      if (familyBranchId) {
        const branch = await this.branches.findReadable(
          animalId,
          familyBranchId,
        );
        const member =
          branch &&
          [branch.partner, ...branch.children].find(
            (entry) => entry?.type === 'MANUAL' && entry.id === relativeId,
          );
        if (!branch || !member) throw this.missing();
        origin = member.treeAnimalId ?? branch.root.id;
      }
      if (
        origin !== animalId &&
        !(await this.registered.findConnectedAnimalSummaries([origin], actor))
          .length
      )
        throw this.missing();
      const relative = await this.relatives.find(origin, relativeId);
      if (!relative) throw this.missing();
      return { origin, relative };
    };

    const { origin, relative } = await resolve();
    const { photo } = relative;
    let signed: Awaited<ReturnType<ManualPhotoStorage['download']>> | undefined;
    if (photo) {
      await this.assertPhotoOwner(origin, photo.ownerId);
      signed = await this.storage.download(
        manualPhotoKey(photo.ownerId, origin, relativeId, photo.revision),
        photo.versionId,
      );
    }

    // The branch or the source tree could have changed while signing.
    const latest = await resolve();
    if (latest.origin !== origin) throw this.missing();
    if (photo) {
      const current = latest.relative.photo;
      if (
        current?.ownerId !== photo.ownerId ||
        current.revision !== photo.revision ||
        current.versionId !== photo.versionId
      )
        throw this.missing();
      await this.assertPhotoOwner(origin, photo.ownerId);
    }
    const creatorId = await this.relatives.creatorId(latest.relative);
    const tutorName = creatorId
      ? await this.relatives.tutorName(creatorId)
      : null;
    return {
      ...manualRelativeView(latest.relative),
      treeAnimalId: origin,
      tutorName,
      readOnly:
        Boolean(authorizeConnectedPath) ||
        origin !== animalId ||
        creatorId !== actor,
      ...(signed && {
        photoUrl: signed.downloadUrl,
        photoExpiresIn: signed.expiresIn,
      }),
    };
  }

  private async assertPhotoOwner(origin: string, ownerId: string) {
    try {
      await this.access.findOwnedAnimal(origin, ownerId);
    } catch (error) {
      if (error instanceof ForbiddenError) throw this.missing();
      throw error;
    }
  }

  private missing() {
    return new ResourceNotFoundError(
      'Manual relative was not found in this tree',
    );
  }
}
