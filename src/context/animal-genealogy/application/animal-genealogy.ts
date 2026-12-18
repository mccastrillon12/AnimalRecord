import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { validate as isUuid, v5 as uuidFromKey } from 'uuid';
import { AnimalAccessPolicy } from '../../animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../animal-transfer/application/animal-write-coordinator';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  FAMILY_BRANCH_STORE,
  type FamilyBranchStore,
} from '../domain/family-branch';
import {
  type AddManualRelative,
  type EditManualRelative,
  MANUAL_RELATIVE_STORE,
  manualBirthView,
  type ManualBirth,
  type ManualRelative,
  type ManualRelativeRecord,
  type ManualRelativeProfile,
  type ManualRelativeStore,
} from '../domain/manual-relative';
import {
  REGISTERED_GENEALOGY,
  type RegisteredGenealogyStore,
} from '../domain/registered-genealogy';

function assertCalendarDate(date?: string): void {
  if (date === undefined) return;
  const time = Date.parse(date);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
    !Number.isFinite(time) ||
    new Date(time).toISOString().slice(0, 10) !== date
  ) {
    throw new InvalidArgumentError('Dates must be valid YYYY-MM-DD values');
  }
}

export function manualRelativeFields(
  animalId: string,
  input: AddManualRelative,
) {
  const { relationship, familyPartnerId } = input;
  const anchorId = input.anchorId ?? animalId;
  if (
    familyPartnerId !== undefined &&
    (relationship !== 'CHILD' || familyPartnerId === anchorId)
  )
    throw new InvalidArgumentError(
      'A shared child requires two distinct parents',
    );
  return {
    anchorId,
    relationship,
    ...validateProfile({ ...input, isAlive: input.isAlive ?? true }),
    ...validateManualBirth(input),
    ...(familyPartnerId && { familyPartnerId }),
  };
}

function validateManualBirth(input: ManualBirth): ManualBirth {
  const {
    birthDate,
    unknownBirthDate,
    approximateAgeMinMonths: min,
    approximateAgeMaxMonths: max,
  } = input;
  if (unknownBirthDate === true) {
    if (
      birthDate ||
      min == null ||
      max == null ||
      !Number.isSafeInteger(min) ||
      !Number.isSafeInteger(max) ||
      min < 0 ||
      max < min
    )
      throw new InvalidArgumentError(
        'An approximate age requires a valid month range and no birth date',
      );
    return {
      unknownBirthDate: true,
      approximateAgeMinMonths: min,
      approximateAgeMaxMonths: max,
    };
  }
  if (min != null || max != null)
    throw new InvalidArgumentError(
      'An approximate age requires unknownBirthDate',
    );
  return birthDate ? { birthDate } : {};
}

function editedBirth(current: ManualRelativeRecord, edit: EditManualRelative) {
  const {
    birthDate,
    unknownBirthDate,
    approximateAgeMinMonths,
    approximateAgeMaxMonths,
  } = edit;
  if (
    [
      birthDate,
      unknownBirthDate,
      approximateAgeMinMonths,
      approximateAgeMaxMonths,
    ].every((value) => value === undefined)
  )
    return undefined;
  const previous = manualBirthView(current);
  const approximate =
    unknownBirthDate ??
    (birthDate === undefined && previous.unknownBirthDate === true);
  const normalized = validateManualBirth({
    birthDate:
      birthDate ??
      (birthDate === undefined && !approximate
        ? previous.birthDate
        : undefined),
    unknownBirthDate: approximate,
    approximateAgeMinMonths:
      approximateAgeMinMonths ??
      (approximate ? previous.approximateAgeMinMonths : undefined),
    approximateAgeMaxMonths:
      approximateAgeMaxMonths ??
      (approximate ? previous.approximateAgeMaxMonths : undefined),
  });
  return {
    birthDate: normalized.birthDate,
    unknownBirthDate: normalized.unknownBirthDate,
    approximateAgeMinMonths: normalized.approximateAgeMinMonths,
    approximateAgeMaxMonths: normalized.approximateAgeMaxMonths,
    approximateAgeMonths: undefined,
  };
}

function validateProfile(
  profile: ManualRelativeProfile,
): ManualRelativeProfile {
  const name = profile.name.trim();
  if (!name)
    throw new InvalidArgumentError('A manual relative must have a name');
  const { sex, birthDate, isAlive, deathDate } = profile;
  assertCalendarDate(birthDate);
  assertCalendarDate(deathDate);
  if (isAlive && deathDate)
    throw new InvalidArgumentError(
      'A living relative cannot have a death date',
    );
  if (birthDate && deathDate && deathDate < birthDate)
    throw new InvalidArgumentError('Death date cannot precede birth date');
  return { name, sex, birthDate, isAlive, deathDate };
}

export function manualRelativeView(
  relative: ManualRelativeRecord,
): ManualRelative {
  const {
    _id,
    anchorId,
    relationship,
    name,
    sex,
    isAlive,
    deathDate,
    createdAt,
    photo,
    familyPartnerId,
  } = relative;
  return {
    id: _id,
    anchorId,
    relationship,
    name,
    sex,
    ...manualBirthView(relative),
    isAlive,
    deathDate,
    createdAt,
    ...(familyPartnerId && { familyPartnerId }),
    ...(photo && { photoRevision: photo.revision }),
  };
}

@Injectable()
export class AnimalGenealogy {
  constructor(
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    @Inject(MANUAL_RELATIVE_STORE)
    private readonly relatives: ManualRelativeStore,
    @Inject(FAMILY_BRANCH_STORE)
    private readonly branches: Pick<FamilyBranchStore, 'removeManualRelative'>,
    @Inject(REGISTERED_GENEALOGY)
    private readonly registered: Pick<
      RegisteredGenealogyStore,
      'hasConfirmedPartnerPair'
    >,
  ) {}

  async list(
    actorId: string,
    animalId: string,
    limit: number,
    cursor?: string,
  ) {
    await this.access.findOwnedAnimal(animalId, actorId);
    const rows = await this.relatives.list(animalId, limit + 1, cursor);
    // A transfer may finish between the authorization and the tree read.
    await this.access.findOwnedAnimal(animalId, actorId);
    const page = rows.slice(0, limit);
    return {
      animalId,
      items: page.map(manualRelativeView),
      ...(rows.length > limit && { nextCursor: page[page.length - 1]._id }),
    };
  }

  removeManual(actorId: string, animalId: string, relativeId: string) {
    return this.writes.run(
      [animalId],
      actorId,
      () => this.branches.removeManualRelative(animalId, relativeId),
      { kind: 'GENEALOGY_MANUAL_REMOVE' },
    );
  }

  editManual(
    actorId: string,
    animalId: string,
    relativeId: string,
    edit: EditManualRelative,
  ) {
    if (!Object.keys(edit).length)
      throw new InvalidArgumentError('Send at least one editable field');
    return this.writes.run(
      [animalId],
      actorId,
      async () => {
        const current = await this.relatives.find(animalId, relativeId);
        if (!current)
          throw new ResourceNotFoundError(
            'Manual relative was not found in this tree',
          );
        const birth = editedBirth(current, edit);
        const profile = {
          ...validateProfile({
            name: edit.name ?? current.name,
            sex: edit.sex === undefined ? current.sex : (edit.sex ?? undefined),
            birthDate: birth ? birth.birthDate : current.birthDate,
            isAlive: edit.isAlive ?? current.isAlive,
            deathDate:
              edit.deathDate === undefined
                ? edit.isAlive === true
                  ? undefined
                  : current.deathDate
                : (edit.deathDate ?? undefined),
          }),
          ...birth,
        };
        const saved = await this.relatives.updateProfile(
          current,
          profile,
          await this.relatives.creatorId(current),
        );
        if (!saved)
          throw new ConflictError(
            'The manual relative changed; reload before editing',
          );
        return manualRelativeView(saved);
      },
      { kind: 'GENEALOGY_MANUAL_EDIT' },
    );
  }

  async addManual(
    actorId: string,
    animalId: string,
    key: string,
    input: AddManualRelative,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const fields = manualRelativeFields(animalId, input);
    const { anchorId, familyPartnerId } = fields;
    const fingerprint = createHash('sha256')
      .update(JSON.stringify(fields))
      .digest('hex');
    const id = uuidFromKey(
      `https://animalrecord.app/genealogy/manual/${animalId}/${actorId}/${key.toLowerCase()}`,
      uuidFromKey.URL,
    );

    return this.writes.run(
      [animalId],
      actorId,
      async () => {
        const previous = await this.relatives.find(animalId, id);
        if (previous) return this.result(previous, fingerprint, false);

        const anchor =
          anchorId === animalId
            ? null
            : await this.relatives.find(animalId, anchorId);
        if (anchorId !== animalId && !anchor)
          throw new ResourceNotFoundError(
            'Genealogy anchor was not found in this tree',
          );

        const manualDependencies = anchor ? [anchor._id] : [];
        let registeredPartnerId: string | undefined;
        if (familyPartnerId) {
          const partner = await this.relatives.find(animalId, familyPartnerId);
          if (partner) manualDependencies.push(partner._id);
          const manualPair =
            (partner?.relationship === 'PARTNER' &&
              partner.anchorId === anchorId) ||
            (anchor?.relationship === 'PARTNER' &&
              anchor.anchorId === familyPartnerId &&
              (partner || familyPartnerId === animalId));
          if (!manualPair) {
            if (
              anchor ||
              partner ||
              !(await this.registered.hasConfirmedPartnerPair(
                animalId,
                familyPartnerId,
              ))
            )
              throw new ConflictError(
                'The parents must be a confirmed genealogy pair',
              );
            registeredPartnerId = familyPartnerId;
          }
        }

        const { record, created } = await this.relatives.save(
          {
            ...fields,
            _id: id,
            animalId,
            createdByUserId: actorId,
            fingerprint,
            createdAt: new Date().toISOString(),
          },
          manualDependencies,
          registeredPartnerId,
        );
        return this.result(record, fingerprint, created);
      },
      { kind: 'GENEALOGY_MANUAL_CREATE' },
    );
  }

  private result(
    record: ManualRelativeRecord,
    fingerprint: string,
    created: boolean,
  ) {
    if (record.fingerprint !== fingerprint)
      throw new ConflictError(
        'Idempotency-Key is already used for a different manual relative',
      );
    return { relative: manualRelativeView(record), created };
  }
}
