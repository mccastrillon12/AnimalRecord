import {
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { validate as isUuid } from 'uuid';
import { AnimalTransferReasonCode } from '../../catalogs/domain/animal-transfer-reason';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { ForbiddenError } from '../../shared/domain/errors/ForbiddenError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  CreateTransferRequestInput,
  RequestAnimal,
  TransferAnimalAge,
  TransferRequestRecord,
  TransferRequestStore,
  TransferRequestSummary,
  TransferRequestItemResponse,
  TransferRequestCollision,
  TRANSFER_LIST_FILTERS,
  type DueTransfer,
  assertTransferDecisionOpen,
  isTransferExpired,
  transferExpiresAt,
  type TransferRejection,
  transferRejection,
  transferRejectionFields,
  transferReasonComment,
} from '../domain/transfer-request';
import { TransferOtp } from './transfer-otp';
import type { TransferAcceptanceStart } from './transfer-acceptance-start';
import {
  animalProfilePictureKey,
  type AnimalMediaDownloadStorage,
} from '../../animal-media/domain/animal-media-download-storage';

import { transferRecordId } from '../domain/transfer-record-id';
export { transferRecordId } from '../domain/transfer-record-id';
export const TRANSFER_ACCEPTANCE_DECISION = Symbol(
  'TransferAcceptanceDecision',
);
export const TRANSFER_ITEM_PHOTO_STORAGE = Symbol('TransferItemPhotoStorage');
const invalid = () =>
  new InvalidArgumentError('Invalid transfer request or cursor');
const summary = (
  r: TransferRequestRecord,
  at = new Date().toISOString(),
): TransferRequestSummary => ({
  id: r._id,
  senderId: r.senderId,
  senderName: r.senderName,
  recipientId: r.recipientId,
  recipientName: r.recipientName,
  reasonCode: r.reasonCode,
  reasonName: r.reasonName,
  ...(r.reasonComment !== undefined ? { reasonComment: r.reasonComment } : {}),
  ...(r.rejectionReasonCode !== undefined
    ? {
        rejectionReasonCode: r.rejectionReasonCode,
        rejectionReasonName: r.rejectionReasonName,
      }
    : {}),
  ...(r.rejectionComment !== undefined
    ? { rejectionComment: r.rejectionComment }
    : {}),
  status: isTransferExpired(r, at) ? 'EXPIRED' : r.status,
  version: r.version,
  createdAt: r.createdAt,
  ...(r.expiresAt !== undefined ? { expiresAt: r.expiresAt } : {}),
  ...(r.expiredAt !== undefined ? { expiredAt: r.expiredAt } : {}),
  animalCount: r.animalCount,
  ...(r.decidedAt
    ? { decidedAt: r.decidedAt }
    : r.status === 'EXPIRED'
      ? { decidedAt: null }
      : {}),
});
const encode = (value: Record<string, string>) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
function decode(raw: string, scope: string): Record<string, string> {
  try {
    if (
      typeof raw !== 'string' ||
      raw.length > 512 ||
      !/^[A-Za-z0-9_-]+$/.test(raw)
    )
      throw invalid();
    const value: unknown = JSON.parse(
      Buffer.from(raw, 'base64url').toString('utf8'),
    );
    if (
      !value ||
      typeof value !== 'object' ||
      Array.isArray(value) ||
      Object.values(value).some((v) => typeof v !== 'string')
    )
      throw invalid();
    const cursor = value as Record<string, string>;
    if (cursor.scope !== scope || encode(cursor) !== raw) throw invalid();
    return cursor;
  } catch {
    throw invalid();
  }
}
function ageAtRequest(
  animal: RequestAnimal,
  at: Date,
): TransferAnimalAge | undefined {
  const birthDay =
    typeof animal.birthDate === 'string' ? animal.birthDate.slice(0, 10) : '';
  if (
    animal.unknownBirthDate !== true &&
    /^\d{4}-\d{2}-\d{2}$/.test(birthDay)
  ) {
    const birth = new Date(birthDay);
    if (
      Number.isFinite(birth.getTime()) &&
      birth <= at &&
      birth.toISOString().slice(0, 10) === birthDay
    ) {
      const months =
        (at.getUTCFullYear() - birth.getUTCFullYear()) * 12 +
        at.getUTCMonth() -
        birth.getUTCMonth() -
        Number(at.getUTCDate() < birth.getUTCDate());
      return { type: 'EXACT', months };
    }
  }
  const {
    approximateAgeMinMonths: minMonths,
    approximateAgeMaxMonths: maxMonths,
  } = animal;
  if (
    typeof minMonths === 'number' &&
    typeof maxMonths === 'number' &&
    Number.isSafeInteger(minMonths) &&
    Number.isSafeInteger(maxMonths) &&
    minMonths >= 0 &&
    maxMonths >= minMonths
  )
    return { type: 'APPROXIMATE', minMonths, maxMonths };
}
@Injectable()
export class TransferRequests {
  private readonly logger = new Logger(TransferRequests.name);
  constructor(
    @Inject('TransferRequestStore')
    private readonly store: TransferRequestStore,
    private readonly otp: TransferOtp,
    @Optional()
    @Inject(TRANSFER_ACCEPTANCE_DECISION)
    private readonly acceptance?: Pick<TransferAcceptanceStart, 'start'>,
    @Optional()
    @Inject(TRANSFER_ITEM_PHOTO_STORAGE)
    private readonly photoStorage?: AnimalMediaDownloadStorage,
  ) {}
  async create(actorId: string, key: string, raw: CreateTransferRequestInput) {
    if (
      !isUuid(actorId) ||
      !isUuid(key) ||
      !raw ||
      Object.keys(raw)
        .filter((key) => key !== 'reasonComment')
        .sort()
        .join(',') !== 'animalIds,authorization,reasonCode,recipientId' ||
      !isUuid(raw.recipientId) ||
      raw.recipientId === actorId ||
      !Object.values(AnimalTransferReasonCode).includes(raw.reasonCode) ||
      !Array.isArray(raw.animalIds) ||
      !raw.animalIds.length ||
      raw.animalIds.some((id) => !isUuid(id)) ||
      new Set(raw.animalIds).size !== raw.animalIds.length ||
      !raw.authorization ||
      Object.keys(raw.authorization).sort().join(',') !== 'challengeId,proof' ||
      !isUuid(raw.authorization.challengeId) ||
      typeof raw.authorization.proof !== 'string' ||
      !/^[A-Za-z0-9_-]{43}$/.test(raw.authorization.proof)
    )
      throw invalid();
    const reasonComment = transferReasonComment(
      raw.reasonCode,
      raw.reasonComment,
    );
    const input = Object.freeze({
      recipientId: raw.recipientId,
      reasonCode: raw.reasonCode,
      ...(reasonComment !== undefined ? { reasonComment } : {}),
      animalIds: Object.freeze([...raw.animalIds].sort()),
      authorization: Object.freeze({ ...raw.authorization }),
    });
    const bodyHash = createHash('sha256')
      .update(
        JSON.stringify({
          recipientId: input.recipientId,
          reasonCode: input.reasonCode,
          ...(reasonComment !== undefined ? { reasonComment } : {}),
          animalIds: input.animalIds,
        }),
      )
      .digest('hex');
    const id = transferRecordId('request', actorId, key.toLowerCase());
    await this.store.expireClaims?.(input.animalIds);
    return this.store
      .transaction(async (tx) => {
        const previous = await tx.find(id);
        if (previous) {
          if (previous.senderId !== actorId || previous.bodyHash !== bodyHash)
            throw new ConflictError(
              'Idempotency-Key was already used for another transfer request',
            );
          return { request: summary(previous), replayed: true };
        }
        if (
          input.reasonCode === AnimalTransferReasonCode.Other &&
          !reasonComment
        )
          throw new InvalidArgumentError(
            'OTHER requires a transfer reason comment',
          );
        // Invalid business data later must roll back this consumption in the same session.
        await this.otp.consumeAuthorization(
          actorId,
          input.authorization.challengeId,
          input.authorization.proof,
          tx.session,
        );
        const profiles = new Map<string, { id: string; name: string }>();
        for (const profileId of [actorId, input.recipientId].sort()) {
          const profile = await tx.profile(profileId);
          if (!profile)
            throw new ResourceNotFoundError('Transfer participant not found');
          profiles.set(profileId, profile);
        }
        const reason = await tx.reason(input.reasonCode);
        if (!reason)
          throw new InvalidArgumentError(
            'The transfer reason is not available',
          );
        const animals = await tx.animals(input.animalIds, actorId);
        if (
          animals.length !== input.animalIds.length ||
          new Set(animals.map((a) => a.animalId)).size !==
            input.animalIds.length ||
          animals.some(
            (a) =>
              !input.animalIds.includes(a.animalId) ||
              !Number.isSafeInteger(a.expectedOwnershipVersion) ||
              a.expectedOwnershipVersion < 1,
          )
        )
          throw new ConflictError(
            'The selected animal set or ownership version changed',
          );
        const at = new Date();
        const request: TransferRequestRecord = {
          _id: id,
          senderId: actorId,
          senderName: profiles.get(actorId)!.name,
          recipientId: input.recipientId,
          recipientName: profiles.get(input.recipientId)!.name,
          reasonCode: reason.code,
          reasonName: reason.name,
          ...(reasonComment !== undefined ? { reasonComment } : {}),
          status: 'PENDING',
          version: 1,
          createdAt: at.toISOString(),
          expiresAt: transferExpiresAt(at),
          animalCount: animals.length,
          bodyHash,
          authorizationChallengeId: input.authorization.challengeId,
        };
        await tx.save(
          request,
          animals.map((a) => ({
            animalId: a.animalId,
            animalName: a.animalName,
            animalCode: a.animalCode,
            animalBreed: a.animalBreed,
            animalSex: a.animalSex,
            animalAge: ageAtRequest(a, at),
            expectedOwnershipVersion: a.expectedOwnershipVersion,
            _id: transferRecordId('item', id, a.animalId),
            transferId: id,
            expectedOwnerId: actorId,
            status: 'PENDING',
          })),
        );
        return { request: summary(request), replayed: false };
      })
      .catch(async (error: unknown) => {
        if (error instanceof TransferRequestCollision) {
          // Only a durable business receipt resolves this known uniqueness race.
          // Unknown commit/network errors are not converted to success here.
          const previous = await this.store.find(id);
          if (previous) {
            if (previous.senderId !== actorId || previous.bodyHash !== bodyHash)
              throw new ConflictError(
                'Idempotency-Key was already used for another transfer request',
              );
            return { request: summary(previous), replayed: true };
          }
        }
        throw error;
      });
  }
  async decide(
    actorId: string,
    transferId: string,
    key: string,
    raw: {
      expectedVersion: number;
      acceptedAnimalIds: string[];
    } & TransferRejection,
  ) {
    if (
      !isUuid(actorId) ||
      !isUuid(transferId) ||
      !isUuid(key) ||
      !raw ||
      Object.keys(raw)
        .filter(
          (key) => !['rejectionReasonCode', 'rejectionComment'].includes(key),
        )
        .sort()
        .join(',') !== 'acceptedAnimalIds,expectedVersion' ||
      !Number.isSafeInteger(raw.expectedVersion) ||
      raw.expectedVersion < 1 ||
      raw.expectedVersion >= Number.MAX_SAFE_INTEGER ||
      !Array.isArray(raw.acceptedAnimalIds) ||
      raw.acceptedAnimalIds.some((id) => !isUuid(id)) ||
      new Set(raw.acceptedAnimalIds).size !== raw.acceptedAnimalIds.length
    )
      throw invalid();
    const rejection = transferRejection(raw);
    const version = raw.expectedVersion,
      selected = Object.freeze([...raw.acceptedAnimalIds]),
      operationId = key.toLowerCase();
    // The public module does not provide the internal acceptance service.
    const acceptance = selected.length ? this.acceptance : undefined;
    if (acceptance) {
      await acceptance
        .start({
          actorId,
          transferId,
          operationId,
          expectedVersion: version,
          acceptedAnimalIds: selected,
          ...rejection,
        })
        .catch(async (error: unknown) => {
          if (
            error instanceof ConflictError &&
            error.message === 'ANIMAL_TRANSFER_EXPIRED'
          )
            await this.expireOne(transferId);
          throw error;
        });
    }
    const result = await this.store.transaction(async (tx) => {
      const request = await tx.find(transferId);
      if (!request)
        throw new ResourceNotFoundError('Transfer request not found');
      if (request.recipientId !== actorId)
        throw new ForbiddenError('Only the recipient can decide this request');
      if (acceptance) {
        if (
          request.decisionOperationId !== operationId ||
          request.decisionExpectedVersion !== version ||
          !['PROCESSING', 'ACCEPTED', 'PARTIALLY_ACCEPTED'].includes(
            request.status,
          )
        )
          throw new ServiceUnavailableException(
            'The recorded acceptance result could not be read',
          );
        return summary(request);
      }
      const at = new Date().toISOString();
      if (request.status === 'PENDING' && isTransferExpired(request, at)) {
        await tx.expire(request, at);
        return null;
      }
      assertTransferDecisionOpen(request, at);
      if (selected.length)
        throw new ConflictError(
          'Transfer acceptance is not enabled; no decisions were applied',
        );
      if (
        request.status === 'REJECTED' &&
        request.decisionOperationId === operationId &&
        request.decisionExpectedVersion === version &&
        request.version === version + 1 &&
        request.decidedAt
      ) {
        if (
          JSON.stringify(transferRejection(request)) !==
          JSON.stringify(rejection)
        )
          throw new ConflictError(
            'Idempotency-Key was already used for another rejection reason',
          );
        return summary(request);
      }
      if (request.status !== 'PENDING' || request.version !== version)
        throw new ConflictError(
          'Transfer request changed; refresh before deciding',
        );
      const updated = await tx.rejectAll(
        { ...request, ...transferRejectionFields(rejection) },
        operationId,
        at,
      );
      return summary(updated);
    });
    if (!result) throw new ConflictError('ANIMAL_TRANSFER_EXPIRED');
    return result;
  }

  private async expireOne(id: string) {
    return this.store.transaction(async (tx) => {
      const request = await tx.find(id);
      const at = new Date().toISOString();
      if (request?.status === 'PENDING' && isTransferExpired(request, at)) {
        await tx.expire(request, at);
        return tx.find(id);
      }
      return request;
    });
  }
  async expirePage(after?: DueTransfer): Promise<DueTransfer | undefined> {
    const at = new Date().toISOString();
    const limit = 20;
    const due = await this.store.listDue(at, limit, after);
    let processed = 0;
    let releasedAnimals = 0;
    let failures = 0;
    for (const row of due) {
      try {
        const result = await this.expireOne(row._id);
        if (result?.status === 'EXPIRED') {
          processed++;
          releasedAnimals += result.animalCount;
        }
      } catch {
        failures++;
        this.logger.warn({
          event: 'transfer-expiration-unconfirmed',
          transferId: row._id,
        });
      }
    }
    if (due.length)
      this.logger.log({
        event: 'transfer-expiration-batch',
        processed,
        releasedAnimals,
        failures,
        oldestDelayMs: Date.parse(at) - Date.parse(due[0].expiresAt),
      });
    return due.length === limit ? due.at(-1) : undefined;
  }
  async list(
    actorId: string,
    direction: 'INCOMING' | 'OUTGOING' = 'INCOMING',
    limit = 20,
    cursor?: string,
    status?: TransferRequestRecord['status'],
  ) {
    if (
      !isUuid(actorId) ||
      !['INCOMING', 'OUTGOING'].includes(direction) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50 ||
      (status !== undefined && !TRANSFER_LIST_FILTERS.some((s) => s === status))
    )
      throw invalid();
    const scope = `${actorId}:${direction}${status ? `:${status}` : ''}`;
    const after = cursor ? decode(cursor, scope) : undefined;
    if (
      after &&
      (Object.keys(after).sort().join(',') !== 'at,id,scope' ||
        !isUuid(after.id) ||
        !Number.isFinite(Date.parse(after.at)) ||
        new Date(after.at).toISOString() !== after.at)
    )
      throw invalid();
    const at = new Date().toISOString();
    const rows = await this.store.list(
      actorId,
      direction,
      limit + 1,
      after ? { at: after.at, id: after.id } : undefined,
      status,
      at,
    );
    const page = rows.slice(0, limit);
    for (const [index, row] of page.entries()) {
      if (row.status === 'PENDING' && isTransferExpired(row, at))
        page[index] = (await this.expireOne(row._id)) ?? row;
    }
    const last = page.at(-1);
    return {
      items: page.map((row) => summary(row, at)),
      ...(rows.length > limit && last
        ? { nextCursor: encode({ scope, at: last.createdAt, id: last._id }) }
        : {}),
    };
  }
  async detail(
    actorId: string,
    transferId: string,
    limit = 20,
    cursor?: string | null,
  ) {
    if (
      !isUuid(actorId) ||
      !isUuid(transferId) ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 50
    )
      throw invalid();
    const storage = this.photoStorage;
    const { detail, photoKeys } = await this.store.transaction(async (tx) => {
      let request = await tx.find(transferId);
      if (!request)
        throw new ResourceNotFoundError('Transfer request not found');
      if (request.senderId !== actorId && request.recipientId !== actorId)
        throw new ForbiddenError(
          'Only transfer participants can read this request',
        );
      const at = new Date().toISOString();
      if (request.status === 'PENDING' && isTransferExpired(request, at)) {
        await tx.expire(request, at);
        request = (await tx.find(transferId))!;
      }
      const scope = `${actorId}:${transferId}`,
        after = cursor ? decode(cursor, scope) : undefined;
      if (
        after &&
        (!['animalId,scope', 'animalId,scope,version'].includes(
          Object.keys(after).sort().join(','),
        ) ||
          !isUuid(after.animalId) ||
          (after.version !== undefined &&
            (!/^[1-9]\d*$/.test(after.version) ||
              !Number.isSafeInteger(Number(after.version)))))
      )
        throw invalid();
      if (
        after &&
        (after.version !== undefined
          ? Number(after.version) !== request.version
          : request.version !== 1)
      )
        throw new ConflictError(
          'Transfer request changed; reload the item pages',
        );
      const display = summary(request);
      const rows = await tx.items(transferId, limit + 1, after?.animalId),
        page = rows.slice(0, limit),
        last = page.at(-1);
      const items: TransferRequestItemResponse[] = page.map((i) => ({
        id: i._id,
        animalId: i.animalId,
        animalName: i.animalName,
        animalCode: i.animalCode,
        animalBreed: i.animalBreed,
        animalSex: i.animalSex,
        animalAge: i.animalAge,
        status:
          display.status === 'EXPIRED' && i.status === 'PENDING'
            ? 'EXPIRED'
            : i.status,
      }));
      const allowed = new Map<string, string>();
      if (storage) {
        for (const item of page) {
          if (
            display.status !== 'EXPIRED' &&
            (item.status === 'PENDING' || item.status === 'PROCESSING')
          )
            allowed.set(item.animalId, request.senderId);
          if (item.status === 'ACCEPTED' && actorId === request.recipientId)
            allowed.set(item.animalId, request.recipientId);
        }
      }
      const photoKeys = new Map<string, string>();
      if (storage && allowed.size) {
        const photos = await tx.photoSources(
          [...allowed.keys()],
          [...new Set(allowed.values())],
        );
        for (const photo of photos) {
          if (allowed.get(photo.id) !== photo.ownerId) continue;
          const key = animalProfilePictureKey(
            storage,
            photo.ownerId,
            photo.id,
            photo.profilePictureUrl,
          );
          if (key) photoKeys.set(photo.id, key);
        }
      }
      const detail = {
        request: display,
        items,
        ...(display.status === 'EXPIRED' && { nextCursor: null }),
        ...(rows.length > limit && last
          ? {
              nextCursor: encode({
                scope,
                animalId: last.animalId,
                version: String(request.version),
              }),
            }
          : {}),
      };
      return { detail, photoKeys };
    });
    if (!storage || !photoKeys.size) return detail;
    const items = await Promise.all(
      detail.items.map(async (item) => {
        const key = photoKeys.get(item.animalId);
        if (!key) return item;
        try {
          const { downloadUrl } = await storage.signAnimalMediaDownload(key);
          return { ...item, animalProfilePictureUrl: downloadUrl };
        } catch {
          return item;
        }
      }),
    );
    return { ...detail, items };
  }
}
