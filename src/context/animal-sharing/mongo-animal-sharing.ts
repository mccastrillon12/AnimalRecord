import {
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import type { ClientSession, Connection, mongo } from 'mongoose';
import { randomBytes } from 'node:crypto';
import type { AnimalPrimitiveType } from '../animal/domain/animal';
import { prepareTransferFlowStorage } from '../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../shared/domain/errors/ConflictError';
import type { UserPrimitiveType } from '../user/domain/user';

const storage = {
  name: 'animal_public_shares',
  management: 'OWNED',
  indexes: [
    { id: 'ANIMAL_PUBLIC_SHARE_TOKEN', key: { token: 1 }, unique: true },
    {
      id: 'ANIMAL_PUBLIC_SHARE_CONTACT_TOKEN',
      key: { 'contactLinks.token': 1 },
      unique: true,
      sparse: true,
    },
  ],
} as const;
const read = {
  readPreference: 'primary',
  readConcern: { level: 'majority' },
  maxTimeMS: 5000,
} as const;
const write = { writeConcern: { w: 'majority' } } as const;
export const shareTokenPattern = /^[A-Za-z0-9_-]{43}$/;

export type SharingSettings = { showPhone: boolean; showEmail: boolean };
type Ownership = {
  animalId: string;
  ownerId: string;
  ownershipVersion: number;
};
type ContactVisibility = 'phone' | 'email' | 'both';
type ContactLink = { visibility: ContactVisibility; token: string };
type ShareRow = Pick<Ownership, 'ownerId' | 'ownershipVersion'> & {
  _id: string;
  token: string;
  selectedVisibility?: ContactVisibility | null;
  contactLinks?: ContactLink[];
};
type ShareAnimal = Pick<
  AnimalPrimitiveType,
  | 'name'
  | 'code'
  | 'species'
  | 'breed'
  | 'sex'
  | 'reproductiveStatus'
  | 'birthDate'
  | 'unknownBirthDate'
  | 'approximateAgeMinMonths'
  | 'approximateAgeMaxMonths'
  | 'weight'
  | 'temperament'
  | 'allergies'
  | 'purpose'
  | 'feedingType'
  | 'profilePictureUrl'
>;
type ShareOwner = Pick<UserPrimitiveType, 'name' | 'cellPhone' | 'email'>;
const publicAnimal: Record<keyof ShareAnimal | '_id', 0 | 1> = {
  _id: 0,
  name: 1,
  code: 1,
  species: 1,
  breed: 1,
  sex: 1,
  reproductiveStatus: 1,
  birthDate: 1,
  unknownBirthDate: 1,
  approximateAgeMinMonths: 1,
  approximateAgeMaxMonths: 1,
  weight: 1,
  temperament: 1,
  allergies: 1,
  purpose: 1,
  feedingType: 1,
  profilePictureUrl: 1,
};
const defaultSettings: Readonly<SharingSettings> = {
  showPhone: false,
  showEmail: false,
};

function linkSettings(visibility?: ContactVisibility): SharingSettings {
  return {
    showPhone: visibility === 'phone' || visibility === 'both',
    showEmail: visibility === 'email' || visibility === 'both',
  };
}

export function shareOrigin(
  value = process.env.ANIMAL_SHARE_PUBLIC_ORIGIN,
): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (
      url.username ||
      url.password ||
      url.pathname !== '/' ||
      url.search ||
      url.hash
    )
      return undefined;
    if (
      url.protocol === 'https:' ||
      (url.protocol === 'http:' &&
        ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
    )
      return url.origin;
  } catch {
    return undefined;
  }
}

@Injectable()
export class MongoAnimalSharing implements OnModuleInit {
  private readonly logger = new Logger(MongoAnimalSharing.name);
  private prepared = false;

  constructor(@InjectConnection() private readonly connection: Connection) {}

  async onModuleInit() {
    this.prepared = await prepareTransferFlowStorage(
      this.connection.db,
      [storage.name],
      this.logger,
      'animal-sharing',
      [storage],
    );
  }

  private db() {
    if (!this.prepared || !this.connection.db)
      throw new ServiceUnavailableException(
        'Animal sharing storage is unavailable',
      );
    return this.connection.db;
  }

  private rows() {
    return this.db().collection<ShareRow>(storage.name);
  }

  private currentOwnership(
    animalId: string,
    ownerId: string,
    session?: ClientSession,
  ) {
    const options: mongo.FindOptions = session ? { session } : read;
    return this.db()
      .collection<Ownership>('animal_ownership_controls')
      .findOne({ animalId, ownerId }, options);
  }

  private view(row: ShareRow | null) {
    const origin = shareOrigin();
    if (!origin)
      throw new ServiceUnavailableException(
        'Public animal sharing is unavailable',
      );
    if (!row) return { url: null, ...defaultSettings };
    const selected = row.contactLinks?.find(
      ({ visibility }) => visibility === row.selectedVisibility,
    );
    return {
      url: `${origin}/a/${selected?.token ?? row.token}`,
      ...linkSettings(selected?.visibility),
    };
  }

  async settings(animalId: string, ownerId: string) {
    const control = await this.currentOwnership(animalId, ownerId);
    if (!control) return this.view(null);
    const row = await this.rows().findOne(
      { _id: animalId, ownerId, ownershipVersion: control.ownershipVersion },
      read,
    );
    return this.view(row);
  }

  async enable(animalId: string, ownerId: string) {
    if (!shareOrigin())
      throw new ServiceUnavailableException(
        'Public animal sharing is unavailable',
      );
    const control = await this.currentOwnership(animalId, ownerId);
    if (!control) throw new ConflictError('Animal ownership changed');
    const { ownershipVersion } = control;
    const token = randomBytes(32).toString('base64url');
    const sameOwnerPeriod = {
      $and: [
        { $eq: ['$ownerId', ownerId] },
        { $eq: ['$ownershipVersion', ownershipVersion] },
      ],
    };
    const rows = this.rows();
    const row = await rows.findOneAndUpdate(
      { _id: animalId },
      [
        {
          $set: {
            ownerId,
            ownershipVersion,
            token: { $cond: [sameOwnerPeriod, '$token', token] },
            contactLinks: {
              $cond: [sameOwnerPeriod, { $ifNull: ['$contactLinks', []] }, []],
            },
            selectedVisibility: {
              $cond: [
                sameOwnerPeriod,
                { $ifNull: ['$selectedVisibility', null] },
                null,
              ],
            },
            showPhone: false,
            showEmail: false,
          },
        },
      ],
      { ...write, upsert: true, returnDocument: 'after' },
    );
    if (!row) throw new ConflictError('Animal sharing could not be enabled');
    return this.view(row);
  }

  async update(animalId: string, ownerId: string, settings: SharingSettings) {
    if (!shareOrigin())
      throw new ServiceUnavailableException(
        'Public animal sharing is unavailable',
      );
    const control = await this.currentOwnership(animalId, ownerId);
    if (!control) throw new ConflictError('Animal ownership changed');
    const visibility = settings.showPhone
      ? settings.showEmail
        ? 'both'
        : 'phone'
      : settings.showEmail
        ? 'email'
        : null;
    const selection = {
      selectedVisibility: visibility,
      showPhone: false,
      showEmail: false,
    };
    const links = { $ifNull: ['$contactLinks', []] };
    const row = await this.rows().findOneAndUpdate(
      { _id: animalId, ownerId, ownershipVersion: control.ownershipVersion },
      [
        {
          $set: {
            ...selection,
            ...(visibility && {
              contactLinks: {
                $cond: [
                  {
                    $in: [
                      visibility,
                      { $ifNull: ['$contactLinks.visibility', []] },
                    ],
                  },
                  links,
                  {
                    $concatArrays: [
                      links,
                      [
                        {
                          visibility,
                          token: randomBytes(32).toString('base64url'),
                        },
                      ],
                    ],
                  },
                ],
              },
            }),
          },
        },
      ],
      { ...write, returnDocument: 'after' },
    );
    if (!row)
      throw new ConflictError(
        'Enable animal sharing before changing its settings',
      );
    return this.view(row);
  }

  async revoke(animalId: string, ownerId: string) {
    const control = await this.currentOwnership(animalId, ownerId);
    if (!control) return;
    await this.rows().deleteOne(
      { _id: animalId, ownerId, ownershipVersion: control.ownershipVersion },
      write,
    );
  }

  async load(token: string) {
    if (!shareOrigin() || !shareTokenPattern.test(token)) return null;
    return this.connection.transaction(
      async (session) => {
        const share = await this.rows().findOne(
          { $or: [{ token }, { 'contactLinks.token': token }] },
          { session },
        );
        if (!share) return null;
        // The base token never reveals contact information, including legacy QR codes.
        const link =
          share.token === token
            ? undefined
            : share.contactLinks?.find((link) => link.token === token);
        const { showPhone, showEmail } = linkSettings(link?.visibility);
        const animalId = share._id;
        const ownerId = share.ownerId;
        const control = await this.currentOwnership(animalId, ownerId, session);
        if (control?.ownershipVersion !== share.ownershipVersion) return null;
        const db = this.db();
        const animal = await db
          .collection<ShareAnimal>('animals')
          .findOne(
            { id: animalId, ownerId, isActive: { $ne: false } },
            { session, projection: publicAnimal },
          );
        if (!animal) return null;
        const owner = await db.collection<ShareOwner>('users').findOne(
          { id: ownerId },
          {
            session,
            projection: {
              _id: 0,
              name: 1,
              ...(showPhone && { cellPhone: 1 }),
              ...(showEmail && { email: 1 }),
            },
          },
        );
        if (!owner?.name) return null;
        return { animalId, ownerId, animal, owner };
      },
      {
        readPreference: 'primary',
        readConcern: { level: 'snapshot' },
        ...write,
      },
    );
  }
}
