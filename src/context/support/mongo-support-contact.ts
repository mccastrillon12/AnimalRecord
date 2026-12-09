import {
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  ServiceUnavailableException,
} from '@nestjs/common';
import { InjectConnection } from '@nestjs/mongoose';
import { isEmail } from 'class-validator';
import { mongo, type Connection } from 'mongoose';
import { createHash } from 'node:crypto';
import { prepareTransferFlowStorage } from '../animal-transfer/infrastructure/persistence/mongo/prepare-transfer-flow-storage';
import { ConflictError } from '../shared/domain/errors/ConflictError';
import { ResourceNotFoundError } from '../shared/domain/errors/ResourceNotFoundError';
import { Uuid } from '../shared/domain/value-object/Uuid';
import type { UserRepository } from '../user/domain/userRepository';
import type { NodemailerEmailSender } from '../user/infrastructure/email/nodemailer-email-sender';

const storage = {
  name: 'support_contact_operations',
  management: 'OWNED',
  indexes: [],
} as const;
const rateWindow = 15 * 60_000;
const receiptLifetime = 24 * 60 * 60_000;
const rateLimit = 5;

type ContactOperation = {
  _id: string;
  expiresAt: Date;
  digest: string;
  state: 'SENDING' | 'SENT' | 'UNKNOWN';
};
type ContactWindow = { _id: string; expiresAt: Date; count: number };

@Injectable()
export class MongoSupportContact implements OnModuleInit {
  private readonly logger = new Logger(MongoSupportContact.name);
  private prepared = false;

  constructor(
    @InjectConnection() private readonly connection: Connection,
    @Inject('UserRepository') private readonly users: UserRepository,
    @Inject('IEmailSender')
    private readonly email: Pick<NodemailerEmailSender, 'sendSupportMessage'>,
  ) {}

  async onModuleInit() {
    const db = this.connection.db;
    if (
      !db ||
      !(await prepareTransferFlowStorage(
        db,
        [storage.name],
        this.logger,
        'support-contact',
        [storage],
      ))
    )
      return;
    try {
      await db
        .collection(storage.name)
        .createIndex(
          { expiresAt: 1 },
          { name: 'support_contact_expiration', expireAfterSeconds: 0 },
        );
      this.prepared = true;
    } catch {
      this.logger.warn('support-contact-expiration-index-unavailable');
    }
  }

  async send(userId: string, key: string, message: string) {
    const inbox = process.env.SUPPORT_CONTACT_EMAIL?.trim();
    const db = this.connection.db;
    if (!db || !this.prepared || !inbox || !isEmail(inbox))
      throw new ServiceUnavailableException('Support contact is unavailable');

    const user = await this.users.findById(new Uuid(userId));
    if (!user) throw new ResourceNotFoundError('User not found');
    const emailAddress = user.email?.value;
    const usesPhone = user.authMethod.value === 'PHONE';
    const replyTo =
      !usesPhone && emailAddress && isEmail(emailAddress)
        ? emailAddress
        : undefined;
    const phone = usesPhone ? user.cellPhone?.value : undefined;

    const now = Date.now();
    const id = `receipt:${userId}:${key}`;
    const digest = createHash('sha256').update(message).digest('hex');
    const operations = db.collection<ContactOperation>(storage.name);
    const windows = db.collection<ContactWindow>(storage.name);
    const slot = Math.floor(now / rateWindow);
    const state = await this.claim(async (session) => {
      const existing = await operations.findOne({ _id: id }, { session });
      if (existing) {
        if (existing.digest !== digest)
          throw new ConflictError(
            'Idempotency-Key is already used for another contact message',
          );
        return existing.state;
      }
      const window = await windows.findOneAndUpdate(
        { _id: `rate:${userId}:${slot}` },
        {
          $inc: { count: 1 },
          $setOnInsert: { expiresAt: new Date((slot + 1) * rateWindow) },
        },
        { session, upsert: true, returnDocument: 'after' },
      );
      if (!window || window.count > rateLimit)
        throw new HttpException(
          'Contact message limit reached',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      await operations.insertOne(
        {
          _id: id,
          digest,
          state: 'SENDING',
          expiresAt: new Date(now + receiptLifetime),
        },
        { session },
      );
      return 'NEW';
    });
    if (state === 'SENT') return;
    if (state === 'SENDING')
      throw new ConflictError('The contact message is being processed');
    if (state === 'UNKNOWN')
      throw new ServiceUnavailableException(
        'Support delivery could not be confirmed',
      );
    try {
      await this.email.sendSupportMessage({
        inbox,
        name: user.name.value,
        replyTo,
        phone,
        message,
      });
    } catch {
      await operations.updateOne(
        { _id: id, state: 'SENDING' },
        { $set: { state: 'UNKNOWN' } },
        { writeConcern: { w: 'majority' } },
      );
      this.logger.warn('support-contact-mail-unconfirmed');
      throw new ServiceUnavailableException(
        'Support delivery could not be confirmed',
      );
    }
    await operations.updateOne(
      { _id: id, state: 'SENDING' },
      { $set: { state: 'SENT' } },
      { writeConcern: { w: 'majority' } },
    );
  }

  private async claim<T>(
    callback: (session: mongo.ClientSession) => Promise<T>,
  ): Promise<T> {
    const options = {
      readPreference: 'primary',
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    } as const;
    try {
      return await this.connection.transaction(callback, options);
    } catch (error) {
      if (!(error instanceof mongo.MongoServerError) || error.code !== 11000)
        throw error;
      return this.connection.transaction(callback, options);
    }
  }
}
