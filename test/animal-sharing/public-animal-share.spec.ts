import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import * as request from 'supertest';
import { PublicAnimalSharingController } from '../../src/app/animal-sharing/animal-sharing.controller';
import { MongoAnimalSharing } from '../../src/context/animal-sharing/mongo-animal-sharing';
import { CatalogsFinder } from '../../src/context/catalogs/application/catalogs-finder';

describe('Public animal share page', () => {
  let app: INestApplication<Server>;
  const load = jest.fn();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [PublicAnimalSharingController],
      providers: [
        { provide: MongoAnimalSharing, useValue: { load } },
        {
          provide: CatalogsFinder,
          useValue: { findAllSpecies: () => Promise.resolve([]) },
        },
        { provide: 'IStorageService', useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication<INestApplication<Server>>();
    await app.init();
  });

  afterAll(async () => app.close());

  it('serves the branded page with civil age and only the authorized contact', async () => {
    const birthDate = new Intl.DateTimeFormat('sv-SE', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(Date.now() - 86_400_000);
    load.mockResolvedValueOnce({
      animal: {
        name: 'mila <b>',
        code: 'AR-C123',
        species: 'CAT',
        birthDate,
        weight: 1.4,
      },
      owner: { name: 'ana', email: 'Ana.Test@example.test' },
    });
    const result = await request(app.getHttpServer())
      .get('/a/test-token')
      .expect(200)
      .expect('Cache-Control', 'private, no-store')
      .expect('Referrer-Policy', 'no-referrer');
    expect(result.headers['content-security-policy']).toContain(
      "font-src 'self'; script-src 'self'",
    );
    expect(result.text).toContain('Mila &lt;b&gt;');
    expect(result.text).toContain('1 día');
    expect(result.text).toContain('1,4 kg');
    expect(result.text).toContain('Ana.Test@example.test');
    expect(result.text).not.toContain('Número celular');
    expect(result.text).toContain('/a/assets/cat_icon.svg');
    expect(result.text).toContain('viewport-fit=cover');
    expect(result.text).toContain(
      '<img class="watermark" src="/a/assets/R.svg" alt="" width="375" height="296">',
    );
    expect(result.text).toContain(
      'linear-gradient(195deg,#091534,#124775 95%)',
    );
  });

  it.each([
    [6, 11, '6–11 meses'],
    [12, 12, '1 año'],
    [13, 13, '1 año y 1 mes'],
    [18, 18, '1 año y 6 meses'],
    [132, 180, '11–15 años'],
    [11, 18, '11 meses – 1 año y 6 meses'],
  ] as const)(
    'formats an approximate range of %i to %i months',
    async (min, max, expected) => {
      load.mockResolvedValueOnce({
        animal: {
          name: 'Luna',
          code: 'AR-C079',
          species: 'DOG',
          unknownBirthDate: true,
          approximateAgeMinMonths: min,
          approximateAgeMaxMonths: max,
        },
        owner: { name: 'Ana' },
      });
      const result = await request(app.getHttpServer())
        .get('/a/test-token')
        .expect(200);
      expect(result.text).toContain(`Aprox. ${expected}`);
    },
  );

  it('serves only the bundled visual resources and keeps unknown shares private', async () => {
    const client = request(app.getHttpServer());
    await client
      .get('/a/assets/Imagotipo_blanco.png')
      .expect(200)
      .expect('Content-Type', /image\/png/);
    await client.get('/a/assets/NotoSans-Regular.ttf').expect(200);
    await client
      .get('/a/assets/R.svg')
      .expect(200)
      .expect('Content-Type', /image\/svg\+xml/);
    await client
      .get('/a/assets/photo-fallback.js')
      .expect(200)
      .expect('Content-Type', /javascript/);
    await client.get('/a/assets/not-bundled.svg').expect(404);
    load.mockResolvedValueOnce(null);
    await client
      .get('/a/unknown')
      .expect(404)
      .expect('X-Robots-Tag', /noindex/);
  });
});
