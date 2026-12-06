import {
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Server } from 'http';
import * as request from 'supertest';
import {
  AnimalMedicalDocumentController,
  MedicalDocumentController,
} from '../../../src/app/medical-document/medical-document.controller';
import { JwtAuthGuard } from '../../../src/app/auth/jwt-auth.guard';
import { HttpExceptionFilter } from '../../../src/app/shared/filters/http-exception.filter';
import { MedicalDocumentAnalysisRunner } from '../../../src/context/medical-document/application/medical-document-analysis-runner';
import { MedicalDocumentAnalysisRefresher } from '../../../src/context/medical-document/application/medical-document-analysis-refresher';
import { MedicalDocumentReviewer } from '../../../src/context/medical-document/application/medical-document-reviewer';
import { MedicalDocumentFinder } from '../../../src/context/medical-document/application/medical-document-finder';
import { MedicalDocumentDownloader } from '../../../src/context/medical-document/application/medical-document-downloader';
import { MedicalDocumentFeedbackService } from '../../../src/context/medical-document/application/medical-document-feedback-service';
import { MedicalDocumentFieldCatalog } from '../../../src/context/medical-document/application/medical-document-field-catalog';
import { MedicalDocumentReplacementService } from '../../../src/context/medical-document/application/medical-document-replacement-service';
import { MedicalDocumentAssociationRemover } from '../../../src/context/medical-document/application/medical-document-association-remover';
import { MedicalDocumentWriteCoordinator } from '../../../src/context/medical-document/application/medical-document-write-coordinator';
import { AnimalWriteCoordinator } from '../../../src/context/animal-transfer/application/animal-write-coordinator';
import { AnimalWriteInstance } from '../../../src/context/animal-transfer/application/animal-write-instance';
import { createWriteJournalFixture } from '../../animal-transfer/fixtures/animal-write-journal.fixture';
import { AnimalAccessPolicy } from '../../../src/context/animal/application/animal-access-policy';
import {
  MedicalDocument,
  MedicalDocumentStatus,
} from '../../../src/context/medical-document/domain/medical-document';

describe('Medical HTTP write coordination', () => {
  let app: INestApplication<Server>;
  const ownerId = '123e4567-e89b-42d3-a456-426614174001';
  const animalId = '123e4567-e89b-42d3-a456-426614174010';
  const secondAnimalId = '123e4567-e89b-42d3-a456-426614174011';
  const documentId = '123e4567-e89b-42d3-a456-426614174020';
  const candidateId = '123e4567-e89b-42d3-a456-426614174021';
  let document: MedicalDocument;
  const findById = jest.fn();
  const beginWrite = jest.fn();
  const endWrite = jest.fn();
  const group = jest.fn();
  const analyze = jest.fn();
  const refresh = jest.fn();
  const accept = jest.fn();
  const reject = jest.fn();
  const setVaccinationReminderEnabled = jest.fn();
  const replacement = {
    start: jest.fn(),
    accept: jest.fn(),
    reject: jest.fn(),
    relatedDocuments: jest.fn(),
  };
  const remove = jest.fn();
  const journalFixture = createWriteJournalFixture();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [MedicalDocumentController, AnimalMedicalDocumentController],
      providers: [
        AnimalWriteCoordinator,
        { provide: 'AnimalWriteJournal', useValue: journalFixture.journal },
        { provide: AnimalWriteInstance, useValue: journalFixture.instance },
        MedicalDocumentWriteCoordinator,
        {
          provide: AnimalAccessPolicy,
          useValue: { findWritableAnimal: jest.fn().mockResolvedValue({}) },
        },
        {
          provide: 'AnimalOwnershipRepository',
          useValue: {
            findControl: () =>
              Promise.resolve({ ownerId, ownershipVersion: 1 }),
            beginWrite: (input: Parameters<typeof journalFixture.acquire>[0]) =>
              journalFixture.acquire(
                input,
                () => beginWrite(input) as Promise<boolean>,
              ),
            endWrite,
          },
        },
        {
          provide: 'MedicalDocumentRepository',
          useValue: { findAcceptedByGroupId: group },
        },
        { provide: MedicalDocumentFinder, useValue: { findById } },
        { provide: MedicalDocumentAnalysisRunner, useValue: { run: analyze } },
        { provide: MedicalDocumentAnalysisRefresher, useValue: { refresh } },
        {
          provide: MedicalDocumentReviewer,
          useValue: { accept, reject, setVaccinationReminderEnabled },
        },
        { provide: MedicalDocumentReplacementService, useValue: replacement },
        {
          provide: MedicalDocumentAssociationRemover,
          useValue: { run: remove },
        },
        ...[
          MedicalDocumentDownloader,
          MedicalDocumentFeedbackService,
          MedicalDocumentFieldCatalog,
        ].map((provide) => ({ provide, useValue: {} })),
      ],
    })
      .overrideGuard(JwtAuthGuard)
      .useValue({
        canActivate: (context: ExecutionContext) => {
          context.switchToHttp().getRequest<{ user: { id: string } }>().user = {
            id: ownerId,
          };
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
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    jest.resetAllMocks();
    journalFixture.reset();
    document = MedicalDocument.create(
      ownerId,
      [animalId, secondAnimalId],
      'source.pdf',
      'application/pdf',
      10,
      'intake/source.pdf',
      documentId,
    );
    document.markAnalyzing();
    findById.mockImplementation(() => Promise.resolve(document));
    beginWrite.mockResolvedValue(true);
    endWrite.mockResolvedValue(undefined);
    group.mockResolvedValue([]);
    analyze.mockResolvedValue(document);
    refresh.mockResolvedValue(document);
    reject.mockResolvedValue(document);
    setVaccinationReminderEnabled.mockResolvedValue(document);
    replacement.start.mockResolvedValue(document);
    replacement.reject.mockResolvedValue([document]);
    replacement.relatedDocuments.mockResolvedValue([document]);
    remove.mockResolvedValue(undefined);
  });

  const analysisRequest = (path: string) =>
    request(app.getHttpServer())
      .post(path)
      .field('animalIds', JSON.stringify([animalId, secondAnimalId]))
      .attach('file', Buffer.from('%PDF-1.4'), {
        filename: 'source.pdf',
        contentType: 'application/pdf',
      });

  it('accepts only the reminder switch and expected version under the animal write claims', async () => {
    const path =
      '/medical-documents/' + documentId + '/vaccination-reminders/rabies';
    await request(app.getHttpServer())
      .patch(path)
      .send({ enabled: true, documentVersion: 2, nextDoseDate: '2027-03-10' })
      .expect(400);
    expect(beginWrite).not.toHaveBeenCalled();
    await request(app.getHttpServer())
      .patch(path)
      .send({ enabled: false, documentVersion: 2 })
      .expect(200);
    expect(setVaccinationReminderEnabled).toHaveBeenCalledWith(
      documentId,
      ownerId,
      2,
      'rabies',
      false,
    );
    expect([...journalFixture.entries.values()][0]).toMatchObject({
      kind: 'MEDICAL_VACCINATION_REMINDER_TOGGLE',
      callback: 'RETURNED',
    });
  });

  it('passes reminder selections and the confirmed date through the initial review route', async () => {
    accept.mockResolvedValue(document);
    const validatedExtraction = {
      documentType: 'VACCINATION_CARD',
      patientHints: [],
      diagnoses: [],
      medications: [],
      vaccinations: [
        { id: 'rabies', name: 'Rabia', nextDoseDate: '2027-03-10' },
      ],
      medicalOrders: [],
      additionalFields: {},
      warnings: [],
    };
    const assignments = [
      { animalId, extractedItemIds: ['rabies'] },
      { animalId: secondAnimalId, extractedItemIds: [] },
    ];
    const vaccinationReminders = [
      {
        animalId,
        vaccinationId: 'rabies',
        daysBefore: [7, 1, 0],
        enabled: true,
      },
    ];
    await request(app.getHttpServer())
      .put('/medical-documents/' + documentId + '/review')
      .send({
        decision: 'ACCEPT',
        documentVersion: 1,
        finalCategory: 'VACCINATION_CARD',
        assignments,
        validatedExtraction,
        vaccinationReminders,
      })
      .expect(200);
    expect(accept).toHaveBeenCalledWith(
      documentId,
      ownerId,
      1,
      'VACCINATION_CARD',
      expect.objectContaining(validatedExtraction),
      assignments,
      vaccinationReminders,
    );
  });

  it('keeps multipart/status/DTO success intact and claims all animals through analysis', async () => {
    const response = await analysisRequest('/medical-documents/analyze').expect(
      202,
    );
    expect(response.body).toMatchObject({
      id: documentId,
      status: 'ANALYZING',
      animalIds: [animalId, secondAnimalId],
    });
    expect(response.body).not.toHaveProperty('activeWrites');
    expect(beginWrite).toHaveBeenCalledTimes(2);
    expect(endWrite).toHaveBeenCalledTimes(2);
    expect(beginWrite.mock.invocationCallOrder[1]).toBeLessThan(
      analyze.mock.invocationCallOrder[0],
    );
    expect(analyze.mock.invocationCallOrder[0]).toBeLessThan(
      endWrite.mock.invocationCallOrder[0],
    );
    expect([...journalFixture.entries.values()][0]).toMatchObject({
      kind: 'MEDICAL_ANALYZE',
      callback: 'RETURNED',
      lifecycle: 'LOCALLY_FINISHED',
    });
  });

  it('does not start analysis on journal failure and never exposes operation identity as a new medical field', async () => {
    const log = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
    try {
      journalFixture.journal.create.mockRejectedValueOnce(
        new Error('Journal unavailable'),
      );
      const response = await analysisRequest(
        '/medical-documents/analyze',
      ).expect(500);
      expect(response.body).toMatchObject({
        statusCode: 500,
        message: 'Internal server error',
      });
      expect(analyze).not.toHaveBeenCalled();
      expect(beginWrite).not.toHaveBeenCalled();
      expect(response.body).not.toHaveProperty('operationId');
    } finally {
      log.mockRestore();
    }
  });

  it('rejects analysis before calling S3/AI if any animal reservation wins', async () => {
    beginWrite.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    await analysisRequest('/medical-documents/analyze').expect(409);
    expect(analyze).not.toHaveBeenCalled();
    expect(endWrite).toHaveBeenCalledTimes(1);
  });

  it('holds claims during polling and re-fetches the document under the claims', async () => {
    await request(app.getHttpServer())
      .get(`/medical-documents/${documentId}`)
      .expect(200);
    expect(beginWrite).toHaveBeenCalledTimes(2);
    expect(findById).toHaveBeenCalledTimes(4);
    expect(findById.mock.invocationCallOrder[3]).toBeGreaterThan(
      beginWrite.mock.invocationCallOrder[1],
    );
    expect(refresh).toHaveBeenCalledWith(document);
    expect(endWrite).toHaveBeenCalledTimes(2);
    expect([...journalFixture.entries.values()][0].kind).toBe('MEDICAL_POLL');
  });

  it('blocks mutating ANALYZING polling but preserves already completed pure reads', async () => {
    beginWrite.mockResolvedValue(false);
    await request(app.getHttpServer())
      .get(`/medical-documents/${documentId}`)
      .expect(409);
    expect(refresh).not.toHaveBeenCalled();
    document = MedicalDocument.fromPrimitives({
      ...document.toPrimitives(),
      status: MedicalDocumentStatus.Accepted,
    });
    await request(app.getHttpServer())
      .get(`/medical-documents/${documentId}`)
      .expect(200);
    expect(beginWrite).toHaveBeenCalledTimes(1);
    expect(journalFixture.journal.create.mock.calls).toHaveLength(1); // Pure second GET adds no journal.
  });

  it('blocks rejection and candidate cleanup as well as acceptance during transfer processing', async () => {
    beginWrite.mockResolvedValue(false);
    await request(app.getHttpServer())
      .put(`/medical-documents/${documentId}/review`)
      .send({
        decision: 'REJECT',
        documentVersion: 1,
        rejectionReason: 'INCORRECT_INFORMATION',
      })
      .expect(409);
    await request(app.getHttpServer())
      .put(`/medical-documents/${documentId}/replacement-review`)
      .send({
        decision: 'REJECT',
        documentVersion: 1,
        candidateVersion: 1,
        candidateDocumentId: candidateId,
      })
      .expect(409);
    expect(reject).not.toHaveBeenCalled();
    expect(replacement.reject).not.toHaveBeenCalled();
  });

  it('preserves successful rejection and deletion contracts under claims', async () => {
    await request(app.getHttpServer())
      .put(`/medical-documents/${documentId}/review`)
      .send({
        decision: 'REJECT',
        documentVersion: 1,
        rejectionReason: 'INCORRECT_INFORMATION',
      })
      .expect(200);
    await request(app.getHttpServer())
      .delete(
        `/animals/${animalId}/medical-documents/${documentId}?documentVersion=1`,
      )
      .expect(204);
    expect(reject).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledWith(documentId, animalId, ownerId, 1);
    expect(beginWrite).toHaveBeenCalledTimes(4);
    expect(endWrite).toHaveBeenCalledTimes(4);
    expect(
      [...journalFixture.entries.values()].map((entry) => entry.kind),
    ).toEqual(['MEDICAL_REVIEW_REJECT', 'MEDICAL_DELETE']);
  });

  it('blocks replacement analysis and legacy group normalization without changing either', async () => {
    beginWrite.mockResolvedValue(false);
    await analysisRequest(
      `/medical-documents/${documentId}/replacement-analysis`,
    )
      .field('documentVersion', '1')
      .expect(409);
    group.mockResolvedValue([document]);
    await request(app.getHttpServer())
      .get(`/medical-documents/${documentId}/related-documents`)
      .expect(409);
    expect(replacement.start).not.toHaveBeenCalled();
    expect(replacement.relatedDocuments).not.toHaveBeenCalled();
    group.mockResolvedValue([]);
    await request(app.getHttpServer())
      .get(`/medical-documents/${documentId}/related-documents`)
      .expect(200);
    expect(replacement.relatedDocuments).toHaveBeenCalledTimes(1);
  });
});
