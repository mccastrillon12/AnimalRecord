import {
  ExecutionContext,
  INestApplication,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Server } from 'http';
import * as request from 'supertest';
import { NotificationController } from '../../../src/app/notification/notification.controller';
import { Notifications } from '../../../src/context/notification/application/notifications';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { AuthenticatedRequest } from '../../../src/app/shared/authenticated-request';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { notificationFixture } from '../fixtures/notification.fixture';
import { otpActor, otpOther } from '../fixtures/transfer-otp.fixture';

describe('Notification inbox HTTP with real service/adapter and simulated storage', () => {
  let app: INestApplication<Server>, f: ReturnType<typeof notificationFixture>;
  beforeEach(async () => {
    f = notificationFixture();
    await f.store.onModuleInit();
    const module = await Test.createTestingModule({
      controllers: [NotificationController],
      providers: [{ provide: Notifications, useValue: f.service }],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          const req = context
            .switchToHttp()
            .getRequest<
              AuthenticatedRequest & { headers: Record<string, string> }
            >();
          const actor =
            req.headers.authorization === 'Bearer actor'
              ? otpActor
              : req.headers.authorization === 'Bearer other'
                ? otpOther
                : undefined;
          if (!actor) throw new UnauthorizedException();
          req.user = { id: actor };
          return true;
        },
      })
      .compile();
    app = module.createNestApplication<INestApplication<Server>>();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new HttpExceptionFilter());
    await app.init();
  });
  afterEach(async () => {
    await app.close();
  });
  it('reverts read state and dismisses only the selected owned notice on repeated calls', async () => {
    const client = request(app.getHttpServer());
    const url = '/notifications/' + f.id(101);
    const count = '/notifications/unread-count';
    const actor = 'Bearer actor';
    const other = 'Bearer other';
    await client
      .patch(url + '/unread')
      .set('Authorization', other)
      .expect(404);
    await client.delete(url).set('Authorization', other).expect(404);
    await client
      .get(count)
      .set('Authorization', actor)
      .expect(200, { count: 2 });
    const first = await client
      .patch(url + '/unread')
      .set('Authorization', actor)
      .expect(200);
    expect(first.body).toMatchObject({ readAt: null });
    await client
      .patch(url + '/unread')
      .set('Authorization', actor)
      .expect(200, first.body as object);
    await client
      .get(count)
      .set('Authorization', actor)
      .expect(200, { count: 3 });
    await client.delete(url).set('Authorization', actor).expect(204);
    await client.delete(url).set('Authorization', actor).expect(204);
    await client.get(url).set('Authorization', actor).expect(404);
    await client
      .patch(url + '/unread')
      .set('Authorization', actor)
      .expect(404);
    await client
      .get(count)
      .set('Authorization', actor)
      .expect(200, { count: 2 });
    const page = await client
      .get('/notifications')
      .set('Authorization', actor)
      .expect(200);
    expect(
      (page.body as { items: { id: string }[] }).items.map(({ id }) => id),
    ).not.toContain(f.id(101));
    await client
      .get(count)
      .set('Authorization', other)
      .expect(200, { count: 1 });
  });
  it('exposes the sibling references for a direct link and a request decision', async () => {
    const names = {
      relationship: 'SIBLING',
      sourceName: 'Luna',
      targetName: 'Thor',
    } as const;
    const shared = {
      animalId: f.id(251),
      userId: otpActor,
      itemIds: [],
      createdAt: '2026-10-30T14:00:00.000Z',
      title: 'Vínculo de hermanos establecido',
      text: 'Luna y Thor ahora son hermanos.',
    };
    const direct = {
      type: 'ANIMAL_GENEALOGY_LINK_ADDED',
      genealogyAddition: { ...names, relativeAnimalId: f.id(252) },
    } as const;
    const requested = {
      type: 'ANIMAL_GENEALOGY_ACCEPTED',
      genealogyRequestId: f.id(253),
      genealogySibling: names,
    } as const;
    const client = request(app.getHttpServer());
    for (const [index, fields] of [direct, requested].entries()) {
      const id = f.id(255 + index);
      f.rows.push({ ...shared, ...fields, _id: id });
      const path = '/notifications/' + id;
      const detail = await client
        .get(path)
        .set('Authorization', 'Bearer actor')
        .expect(200);
      expect(detail.body).toMatchObject({
        ...fields,
        id,
        animalId: shared.animalId,
        title: shared.title,
        text: shared.text,
        readAt: null,
      });
      await client.get(path).set('Authorization', 'Bearer other').expect(404);
    }
  });
  it('returns a calendar reminder without exposing the event to another recipient', async () => {
    const id = f.id(221);
    const calendarEventId = f.id(222);
    f.rows.push({
      _id: id,
      userId: otpActor,
      type: 'CALENDAR_EVENT_REMINDER',
      calendarEventId,
      itemIds: [],
      title: 'Recordatorio de agenda',
      text: 'Consulta',
      createdAt: '2026-10-30T14:00:00.000Z',
    });
    const client = request(app.getHttpServer());
    const detail = await client
      .get('/notifications/' + id)
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(detail.body).toMatchObject({
      id,
      calendarEventId,
      type: 'CALENDAR_EVENT_REMINDER',
      itemIds: [],
    });
    await client
      .get('/notifications/' + id)
      .set('Authorization', 'Bearer other')
      .expect(404);
  });
  it('returns the vaccination card route in the inbox and scopes the detail to its recipient', async () => {
    const id = f.id(210);
    const animalId = f.id(211);
    const vaccinationReminder = {
      documentId: f.id(212),
      vaccinationId: 'rabies',
      nextDoseDate: '2026-10-30',
      daysBefore: 0,
    };
    f.rows.push({
      _id: id,
      userId: otpActor,
      type: 'ANIMAL_VACCINATION_REMINDER',
      animalId,
      vaccinationReminder,
      itemIds: [],
      title: 'Recordatorio de vacunación',
      text: 'Consulta la próxima dosis de tu animal.',
      createdAt: '2026-10-30T14:00:00.000Z',
    });
    const client = request(app.getHttpServer());
    const inbox = await client
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .expect(200);
    const { items } = inbox.body as { items: Record<string, unknown>[] };
    expect(items[0]).toMatchObject({
      id,
      type: 'ANIMAL_VACCINATION_REMINDER',
      animalId,
      vaccinationReminder,
      itemIds: [],
    });
    expect(items[0]).not.toHaveProperty('transferId');
    expect(items[0]).not.toHaveProperty('genealogyRequestId');
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer actor')
      .expect(200, items[0]);
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer other')
      .expect(404);
  });
  it('returns the genealogy deletion notice and the name saved with the action', async () => {
    const id = f.id(222);
    const animalId = f.id(223);
    const genealogyRemoval = {
      familyBranchId: f.id(224),
      actorName: 'María Ruiz',
    };
    f.rows.push({
      _id: id,
      userId: otpActor,
      type: 'ANIMAL_GENEALOGY_LINK_REMOVED',
      animalId,
      genealogyRemoval,
      itemIds: [],
      title: 'Vínculo de genealogía eliminado',
      text: 'María Ruiz eliminó un vínculo de genealogía.',
      createdAt: '2026-10-30T14:00:00.000Z',
    });
    const client = request(app.getHttpServer());
    await client
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: Record<string, unknown>[] };
        expect(items.find((item) => item.id === id)).toMatchObject({
          genealogyRemoval,
          animalId,
        });
      });
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer other')
      .expect(404);
    await client
      .patch(`/notifications/${id}/read`)
      .set('Authorization', 'Bearer actor')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({
          genealogyRemoval,
          animalId,
          readAt: expect.any(String) as unknown,
        });
        expect(body).not.toHaveProperty('genealogyRequestId');
      });
  });

  it('returns the manual-parent confirmation notice to the recipient with the original actor name', async () => {
    const id = f.id(240);
    const animalId = f.id(241);
    const genealogyAddition = {
      familyBranchId: f.id(242),
      actorName: 'María Ruiz',
    };
    f.rows.push({
      _id: id,
      userId: otpActor,
      type: 'ANIMAL_GENEALOGY_LINK_ADDED',
      animalId,
      genealogyAddition,
      itemIds: [],
      title: 'Progenitor agregado',
      text: 'María Ruiz agregó un progenitor manual a la rama familiar.',
      createdAt: '2026-10-30T14:00:00.000Z',
    });
    const client = request(app.getHttpServer());
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer actor')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id, animalId, genealogyAddition });
        expect(body).not.toHaveProperty('genealogyRequestId');
      });
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer other')
      .expect(404);
  });

  it('shares the inbox and unread count with genealogy while keeping its public references separate', async () => {
    const id = f.id(200);
    f.rows.push({
      _id: id,
      userId: otpActor,
      type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
      genealogyRequestId: f.id(201),
      animalId: f.id(202),
      itemIds: [],
      title: 'Solicitud de parentesco',
      text: 'Solicitud pendiente',
      createdAt: '2026-10-30T12:00:00.000Z',
    });
    const client = request(app.getHttpServer());
    const page = await client
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .expect(200);
    const items = (page.body as { items: Array<Record<string, unknown>> })
      .items;
    expect(items[0]).toMatchObject({
      id,
      type: 'ANIMAL_GENEALOGY_REQUEST_RECEIVED',
      genealogyRequestId: f.id(201),
      animalId: f.id(202),
      itemIds: [],
    });
    expect(items[0]).not.toHaveProperty('transferId');
    expect(items[1]).toHaveProperty('transferId');
    await client
      .get(`/notifications/${id}`)
      .set('Authorization', 'Bearer other')
      .expect(404);
    await client
      .get('/notifications/unread-count')
      .set('Authorization', 'Bearer actor')
      .expect(200, { count: 3 });
    await client
      .patch(`/notifications/${id}/read`)
      .set('Authorization', 'Bearer actor')
      .expect(200);
    await client
      .get('/notifications/unread-count')
      .set('Authorization', 'Bearer actor')
      .expect(200, { count: 2 });
  });
  it('exposes the saved responder in the sender inbox, including after marking the notice read', async () => {
    const id = f.id(215);
    const historicalId = f.id(216);
    const decision = {
      userId: otpActor,
      genealogyRequestId: f.id(217),
      animalId: f.id(218),
      itemIds: [],
      title: 'Aprobación de parentesco',
      text: 'Un tutor aceptó la propuesta.',
      createdAt: '2026-10-30T14:00:00.000Z',
    };
    f.rows.push(
      {
        ...decision,
        _id: id,
        type: 'ANIMAL_GENEALOGY_APPROVAL_ACCEPTED',
        responderName: 'María Ruiz',
      },
      { ...decision, _id: historicalId, type: 'ANIMAL_GENEALOGY_ACCEPTED' },
    );
    const client = request(app.getHttpServer());
    const authorization = ['Authorization', 'Bearer actor'] as const;
    const path = `/notifications/${id}`;
    await client
      .get('/notifications')
      .set(...authorization)
      .expect(200)
      .expect(({ body }) => {
        const { items } = body as { items: Record<string, unknown>[] };
        expect(items.find((item) => item.id === id)).toMatchObject({
          responderName: 'María Ruiz',
        });
        expect(items.find((item) => item.id === historicalId)).toMatchObject({
          responderName: null,
        });
      });
    await client.get(path).set('Authorization', 'Bearer other').expect(404);
    await client
      .get(path)
      .set(...authorization)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id, responderName: 'María Ruiz' });
      });
    await client
      .patch(`${path}/read`)
      .set(...authorization)
      .expect(200)
      .expect(({ body }) => {
        expect(body).toMatchObject({ id, responderName: 'María Ruiz' });
      });
  });

  it('loads the paginated inbox/count and marks only the notice read, preserving its first timestamp on replay', async () => {
    const count = await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(count.body).toEqual({ count: 2 });
    expect(count.headers['cache-control']).toBe('private, no-store');
    const page = await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .query({ limit: 2 })
      .expect(200);
    const body = page.body as {
      items: Array<{ id: string; transferId: string; readAt: string | null }>;
      nextCursor: string;
    };
    expect(body.items).toHaveLength(2);
    expect(body.items).toContainEqual(
      expect.objectContaining({ id: f.id(102), readAt: null }),
    );
    expect(body.nextCursor).toBeDefined();
    expect(JSON.stringify(page.body)).not.toMatch(
      /internalPayload|private payload|userId|_id/,
    );
    expect(page.headers['cache-control']).toBe('private, no-store');
    const next = await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .query({ limit: 2, cursor: body.nextCursor })
      .expect(200);
    expect(next.body).toMatchObject({
      items: [{ id: f.id(100), readAt: null }],
    });
    const read = await request(app.getHttpServer())
      .patch(`/notifications/${f.id(100)}/read`)
      .set('Authorization', 'Bearer actor')
      .send({})
      .expect(200);
    expect(read.headers['cache-control']).toBe('private, no-store');
    expect((read.body as { readAt: string }).readAt).toBeDefined();
    const replay = await request(app.getHttpServer())
      .patch(`/notifications/${f.id(100)}/read`)
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(replay.body).toEqual(read.body);
    const refreshed = await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(refreshed.body).toEqual({ count: 1 });
    await request(app.getHttpServer())
      .post(`/notifications/${f.id(100)}/accept`)
      .set('Authorization', 'Bearer actor')
      .send({})
      .expect(404);
  });
  it('returns only the authenticated user inbox and no distinction between another user notice and a missing notice', async () => {
    const other = await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer other')
      .expect(200);
    expect(
      (other.body as { items: Array<{ id: string }> }).items.map((i) => i.id),
    ).toEqual([f.id(999)]);
    for (const id of [f.id(999), f.id(91)]) {
      const result = await request(app.getHttpServer())
        .patch(`/notifications/${id}/read`)
        .set('Authorization', 'Bearer actor')
        .send({})
        .expect(404);
      expect((result.body as { message: string }).message).toBe(
        'Notification not found',
      );
    }
    expect(f.rows.find((r) => r._id === f.id(999))!.readAt).toBeUndefined();
  });
  it('opens an owned notice without marking it read and hides it from other accounts', async () => {
    const path = `/notifications/${f.id(100)}`;
    const before = f.snapshot();
    await request(app.getHttpServer()).get(path).expect(401);
    await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer other')
      .expect(404);
    const detail = await request(app.getHttpServer())
      .get(path)
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(detail.body).toMatchObject({ id: f.id(100), readAt: null });
    expect(f.snapshot()).toEqual(before);
  });
  it('requires authentication before queries or writes on every endpoint', async () => {
    await request(app.getHttpServer()).get('/notifications').expect(401);
    await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .expect(401);
    await request(app.getHttpServer())
      .patch(`/notifications/${f.id(100)}/read`)
      .send({})
      .expect(401);
    expect(f.calls).toEqual([]);
  });
  it.each([
    { limit: 0 },
    { limit: 51 },
    { cursor: 'invalid' },
    { userId: otpOther },
    { status: 'PENDING' },
  ])('rejects unsupported query %j', async (query) => {
    await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer actor')
      .query(query)
      .expect(400);
    expect(f.calls).toEqual([]);
  });
  it.each([
    { userId: otpOther },
    { readAt: '2020-01-01T00:00:00.000Z' },
    { decision: 'ACCEPTED' },
  ])(
    'rejects an alternate owner, timestamp or transfer decision %j',
    async (body) => {
      await request(app.getHttpServer())
        .patch(`/notifications/${f.id(100)}/read`)
        .set('Authorization', 'Bearer actor')
        .send(body)
        .expect(400);
      expect(f.calls).toEqual([]);
    },
  );
  it('rejects another actor cursor and malformed notification IDs before a write', async () => {
    const page = await f.service.list(otpActor, 1);
    f.calls.length = 0;
    await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer other')
      .query({ cursor: page.nextCursor })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/notifications/invalid/read')
      .set('Authorization', 'Bearer actor')
      .send({})
      .expect(400);
    expect(f.calls).toEqual([]);
  });
  it('returns sanitized 503 without concealing a failure behind an empty inbox or zero count', async () => {
    f.flags.readFailure = true;
    for (const path of ['/notifications', '/notifications/unread-count']) {
      const result = await request(app.getHttpServer())
        .get(path)
        .set('Authorization', 'Bearer actor')
        .expect(503);
      expect(Object.keys(result.body as object).sort()).toEqual([
        'message',
        'path',
        'statusCode',
        'timestamp',
      ]);
      expect(JSON.stringify(result.body)).not.toMatch(
        /private|credentials|provider|URI/,
      );
    }
  });
  it('marks all pages read and preserves later arrivals when Flutter reuses the same key', async () => {
    const path = '/notifications/read-all';
    const key = f.id(50);
    const send = () =>
      request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer actor')
        .set('Idempotency-Key', key)
        .send({});
    const result = await send().expect(204);
    expect(result.text).toBe('');
    expect(result.headers['cache-control']).toBe('private, no-store');
    expect(
      f.rows
        .filter(({ userId }) => userId === otpActor)
        .every(({ readAt }) => readAt),
    ).toBe(true);
    expect(
      f.rows.find(({ userId }) => userId === otpOther)?.readAt,
    ).toBeUndefined();
    f.rows.push({ ...f.rows[0], _id: f.id(500), readAt: undefined });
    await send().expect(204);
    const count = await request(app.getHttpServer())
      .get('/notifications/unread-count')
      .set('Authorization', 'Bearer actor')
      .expect(200);
    expect(count.body).toEqual({ count: 1 });
  });
  it('requires an authenticated account, a UUID key and an empty body before writing', async () => {
    const path = '/notifications/read-all';
    await request(app.getHttpServer())
      .patch(path)
      .set('Idempotency-Key', f.id(50))
      .expect(401);
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer actor')
      .expect(400);
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer actor')
      .set('Idempotency-Key', 'invalid')
      .expect(400);
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer actor')
      .set('Idempotency-Key', f.id(50))
      .send({ userId: otpOther })
      .expect(400);
    expect(f.model.db.startSession).not.toHaveBeenCalled();
  });
  it('documents the inbox operations with owner authentication and optional read timestamp', () => {
    const spec = SwaggerModule.createDocument(
      app,
      new DocumentBuilder().addBearerAuth(undefined, 'access-token').build(),
    );
    expect(Object.keys(spec.paths)).toEqual([
      '/notifications',
      '/notifications/unread-count',
      '/notifications/{id}',
      '/notifications/read-all',
      '/notifications/{id}/read',
      '/notifications/{id}/unread',
    ]);
    expect(spec.paths['/notifications/{id}'].get!.security).toEqual([
      { 'access-token': [] },
    ]);
    expect(spec.paths['/notifications/{id}/read'].patch!.security).toEqual([
      { 'access-token': [] },
    ]);
    expect(
      spec.paths['/notifications/read-all'].patch?.responses,
    ).toHaveProperty('204');
    expect(spec.paths['/notifications/{id}'].delete?.responses).toHaveProperty(
      '204',
    );
    const schema = spec.components!.schemas!.NotificationResponseDto as {
      required: string[];
      properties: object;
    };
    expect(schema.required).toContain('readAt');
    expect(schema.properties).toHaveProperty('readAt.nullable', true);
    expect(Object.keys(schema.properties)).not.toContain('userId');
  });
});
