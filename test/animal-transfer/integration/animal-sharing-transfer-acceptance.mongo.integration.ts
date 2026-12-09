import {
  ValidationPipe,
  type ExecutionContext,
  type INestApplication,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import {
  AnimalSharingController,
  PublicAnimalSharingController,
} from '../../../src/app/animal-sharing/animal-sharing.controller';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { SupportContactController } from '../../../src/app/support/support-contact.controller';
import { AnimalAccessPolicy } from '../../../src/context/animal/application/animal-access-policy';
import { Animal } from '../../../src/context/animal/domain/animal';
import { MongoAnimalRepository } from '../../../src/context/animal/infrastructure/persistence/mongo/mongo-animal-repository';
import { MongoAnimalSharing } from '../../../src/context/animal-sharing/mongo-animal-sharing';
import { AnimalWriteCoordinator } from '../../../src/context/animal-transfer/application/animal-write-coordinator';
import { CatalogsFinder } from '../../../src/context/catalogs/application/catalogs-finder';
import { MongoSupportContact } from '../../../src/context/support/mongo-support-contact';
import { MongoUserRepository } from '../../../src/context/user/infrastructure/persistence/mongo/mongo-user-repository';
import { promotionTestId as id } from '../fixtures/media-promotion.fixture';
import { archiveAnimal } from '../fixtures/ownership-archive.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';
import { TransferAcceptanceMongoFixture } from './support/transfer-acceptance-mongo-fixture';
import { readAcceptanceMongoSettings } from './support/transfer-acceptance-mongo-safety';

describe('Public animal profile and Contact Us with MongoDB and HTTP', () => {
  const fixture = new TransferAcceptanceMongoFixture();
  const animalId = id(910);
  const route = `/animals/${animalId}/share`;
  const sendSupportMessage = jest.fn<Promise<void>, [unknown]>();
  const photoKey = `users/${otpActor}/animals/${animalId}/profile_1.png`;
  const email = 'ana@example.test';
  const phone = '+573101234567';
  const env = process.env;
  let app: INestApplication<Server> | undefined;

  beforeAll(async () => {
    process.env = {
      ...env,
      ANIMAL_SHARE_PUBLIC_ORIGIN: 'https://ficha.example.test',
      SUPPORT_CONTACT_EMAIL: 'contacto@example.test',
    };
    await fixture.open(readAcceptanceMongoSettings(process.env));
    const { connection, rows, ownership, writer } = fixture.left;
    const repository = new MongoAnimalRepository(rows.animals as never);
    const support = new MongoSupportContact(
      connection,
      new MongoUserRepository(rows.users as never),
      { sendSupportMessage },
    );
    const module = await Test.createTestingModule({
      controllers: [
        AnimalSharingController,
        PublicAnimalSharingController,
        SupportContactController,
      ],
      providers: [
        {
          provide: MongoAnimalSharing,
          useValue: new MongoAnimalSharing(connection),
        },
        { provide: MongoSupportContact, useValue: support },
        {
          provide: AnimalAccessPolicy,
          useValue: new AnimalAccessPolicy(repository, ownership),
        },
        { provide: AnimalWriteCoordinator, useValue: writer },
        {
          provide: CatalogsFinder,
          useValue: { findAllSpecies: () => Promise.resolve([]) },
        },
        {
          provide: 'IStorageService',
          useValue: {
            getFileKey: (url: string) => new URL(url).pathname.slice(1),
            signAnimalMediaDownload: () =>
              Promise.resolve({
                downloadUrl: 'https://storage.example.test/signed',
              }),
          },
        },
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate(context: ExecutionContext) {
          const req = context.switchToHttp().getRequest<{
            headers: { authorization?: string };
            user?: { id: string };
          }>();
          if (!req.headers.authorization) return false;
          req.user = { id: req.headers.authorization };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
    await rows.users.collection.insertMany([
      {
        id: otpActor,
        name: 'Ana <Tutor>',
        identificationType: 'CC',
        identificationNumber: 'PRIVATE-1',
        email,
        cellPhone: '+573001112233',
        authMethod: 'EMAIL',
        isVerified: true,
      },
      {
        id: otpOther,
        name: 'Luis Tutor',
        identificationType: 'CC',
        identificationNumber: 'PRIVATE-2',
        email: 'luis@example.test',
        cellPhone: phone,
        authMethod: 'PHONE',
        isVerified: true,
      },
    ]);
    await repository.insert(
      Animal.fromPrimitives({
        ...archiveAnimal,
        id: animalId,
        ownerId: otpActor,
        name: 'Pecas <b>',
        birthDate: '2020-01-01',
        profilePictureUrl: `https://storage.example.test/${photoKey}`,
        diagnosis: ['PRIVATE DIAGNOSIS'],
      }),
    );
  });

  afterAll(async () => {
    process.env = env;
    try {
      await app?.close();
    } finally {
      await fixture.close();
    }
  });

  const api = () => request(app!.getHttpServer());

  it('keeps contact permissions on each QR and invalidates all links from the prior ownership period', async () => {
    const enable = (actor = otpActor) =>
      api().post(route).set('Authorization', actor);
    const settings = (actor = otpActor) =>
      api().get(route).set('Authorization', actor);
    const edit = () => api().put(route).set('Authorization', otpActor);
    await api().get(route).expect(403);
    await settings().expect(200, {
      url: null,
      showPhone: false,
      showEmail: false,
    });
    await enable(otpOther).expect(403);
    const first = (await enable().expect(200)).body as {
      url: string;
      showPhone: boolean;
      showEmail: boolean;
    };
    expect(first).toMatchObject({ showPhone: false, showEmail: false });
    await enable().expect(200, first);
    const path = new URL(first.url).pathname;
    const { rows, connection } = fixture.left;
    const publicRows = connection.db!.collection<{ _id: string }>(
      'animal_public_shares',
    );
    // Simulate a link issued before per-link permissions existed, when both toggles were active.
    await publicRows.updateOne(
      { _id: animalId },
      {
        $set: { showPhone: true, showEmail: true },
        $unset: { contactLinks: '', selectedVisibility: '' },
      },
    );
    await settings().expect(200, first);
    const initial = await api()
      .get(path)
      .expect(200)
      .expect('Content-Type', /text\/html/)
      .expect('Cache-Control', 'private, no-store')
      .expect('X-Robots-Tag', /noindex/);
    expect(initial.text).toContain('Ana &lt;Tutor&gt;');
    expect(initial.text).toContain('Pecas &lt;b&gt;');
    for (const value of [
      email,
      '+573001112233',
      'PRIVATE-1',
      'PRIVATE DIAGNOSIS',
      otpActor,
      '2020-01-01',
      'storage.example.test',
    ])
      expect(initial.text).not.toContain(value);
    const fetch = jest.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response('synthetic PNG', {
        headers: { 'Content-Type': 'image/png' },
      }),
    );
    try {
      await api()
        .get(`${path}/photo`)
        .expect(200)
        .expect('Content-Type', /image\/png/);
      expect(fetch).toHaveBeenCalledWith(
        'https://storage.example.test/signed',
        expect.any(Object),
      );
    } finally {
      fetch.mockRestore();
    }
    const select = async (showPhone: boolean, showEmail: boolean) => {
      const result = await edit().send({ showPhone, showEmail }).expect(200);
      const body = result.body as typeof first;
      expect(body).toMatchObject({ showPhone, showEmail });
      return new URL(body.url).pathname;
    };
    const emailPath = await select(false, true);
    const withEmail = await api().get(emailPath).expect(200);
    expect(withEmail.text).toContain(email);
    expect(withEmail.text).not.toContain('+573001112233');
    const phonePath = await select(true, false);
    const withPhone = await api().get(phonePath).expect(200);
    expect(withPhone.text).toContain('+573001112233');
    expect(withPhone.text).not.toContain(email);

    const bothPath = await select(true, true);
    expect(new Set([path, emailPath, phonePath, bothPath]).size).toBe(4);
    expect(await select(true, true)).toBe(bothPath);
    await settings().expect(200, {
      url: `https://ficha.example.test${bothPath}`,
      showPhone: true,
      showEmail: true,
    });
    expect(await select(false, false)).toBe(path);
    await enable().expect(200, first);
    const afterSharing = await api().get(path).expect(200);
    expect(afterSharing.text).not.toContain(email);
    expect(afterSharing.text).not.toContain('+573001112233');
    const withBoth = await api().get(bothPath).expect(200);
    expect(withBoth.text).toContain(email);
    expect(withBoth.text).toContain('+573001112233');
    const transfer = (ownerId: string, ownershipVersion: number) => {
      const at = new Date().toISOString();
      return connection.transaction(async (session) => {
        await rows.animals
          .updateOne({ id: animalId }, { $set: { ownerId } }, { session })
          .exec();
        await rows.controls
          .updateOne(
            { animalId },
            { $set: { ownerId, ownershipVersion } },
            { session },
          )
          .exec();
        await rows.periods
          .updateOne(
            { animalId, status: 'ACTIVE' },
            { $set: { status: 'CLOSED', endedAt: at } },
            { session },
          )
          .exec();
        await rows.periods.collection.insertOne(
          {
            id: id(920 + ownershipVersion),
            animalId,
            ownerId,
            ownershipVersion,
            status: 'ACTIVE',
            startProvenance: 'TRANSFER',
            startedAt: at,
            startedAtKnown: true,
          },
          { session },
        );
      });
    };
    await transfer(otpOther, 2);
    for (const link of [path, emailPath, phonePath, bothPath])
      await api().get(link).expect(404);
    await api().get(`${path}/photo`).expect(404);
    await settings().expect(403);
    await settings(otpOther).expect(200, {
      url: null,
      showPhone: false,
      showEmail: false,
    });
    await transfer(otpActor, 3);
    await api().get(path).expect(404);
    await settings().expect(200, {
      url: null,
      showPhone: false,
      showEmail: false,
    });
    // The transfer above deliberately exercises the public guard without replacing the old token.
    expect(await publicRows.countDocuments({})).toBe(1);
    const renewed = (await enable().expect(200)).body as { url: string };
    const renewedPath = new URL(renewed.url).pathname;
    expect(renewedPath).not.toBe(path);
    await api().get(renewedPath).expect(200);
    const renewedContact = await select(true, true);
    expect(renewedContact).not.toBe(bothPath);
    await api().delete(route).set('Authorization', otpActor).expect(204);
    await api().get(renewedPath).expect(404);
    await api().get(renewedContact).expect(404);
  });

  it('routes replies based on account registration and deduplicates accepted or uncertain sends', async () => {
    const send = (actor: string, key: string) =>
      api()
        .post('/support/contact')
        .set('Authorization', actor)
        .set('Idempotency-Key', key);
    await send(otpActor, id(911)).send({ message: '   ' }).expect(400);
    await send(otpActor, id(911))
      .send({ message: 'Consulta correo' })
      .expect(200, { status: 'SENT' });
    await send(otpActor, id(911))
      .send({ message: ' Consulta correo ' })
      .expect(200);
    await send(otpActor, id(911))
      .send({ message: 'Mensaje distinto' })
      .expect(409);
    await send(otpOther, id(911))
      .send({ message: 'Consulta celular' })
      .expect(200);
    expect(sendSupportMessage.mock.calls).toEqual([
      [
        {
          inbox: 'contacto@example.test',
          name: 'Ana <Tutor>',
          replyTo: email,
          phone: undefined,
          message: 'Consulta correo',
        },
      ],
      [
        {
          inbox: 'contacto@example.test',
          name: 'Luis Tutor',
          replyTo: undefined,
          phone,
          message: 'Consulta celular',
        },
      ],
    ]);
    sendSupportMessage.mockRejectedValueOnce(
      new Error('Synthetic SMTP failure'),
    );
    await send(otpActor, id(912)).send({ message: 'Sin acuse' }).expect(503);
    await send(otpActor, id(912)).send({ message: 'Sin acuse' }).expect(503);
    expect(sendSupportMessage).toHaveBeenCalledTimes(3);
  });
});
