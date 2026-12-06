import {
  MedicalDocument,
  MedicalDocumentClassificationOutcome,
  MedicalDocumentExtraction,
  MedicalDocumentRejectionReason,
  MedicalDocumentStatus,
  MedicalDocumentType,
} from '../../../src/context/medical-document/domain/medical-document';
import { InvalidArgumentError } from '../../../src/context/shared/domain/errors/InvalidArgumentError';

describe('MedicalDocument', () => {
  const animalId = '123e4567-e89b-42d3-a456-426614174000';
  const documentLocations = [
    {
      animalId,
      storageKey:
        'users/owner/animals/animal/medical-documents/prescriptions/document/source.pdf',
    },
  ];
  const extraction: MedicalDocumentExtraction = {
    documentType: MedicalDocumentType.Prescription,
    patientHints: [],
    diagnoses: [{ id: 'diagnosis-1', name: 'Dermatitis' }],
    medications: [{ id: 'medication-1', name: 'Amoxicilina' }],
    vaccinations: [],
    medicalOrders: [],
    additionalFields: {},
    warnings: [],
  };
  const documentCode = {
    value: 'F-57-01',
    sequence: 1,
    countryCode: '57',
  };

  function analyzedDocument(
    requestedCategory:
      | MedicalDocumentType
      | undefined = MedicalDocumentType.Prescription,
  ): MedicalDocument {
    const document = MedicalDocument.create(
      '123e4567-e89b-42d3-a456-426614174001',
      [animalId],
      'formula.pdf',
      'application/pdf',
      100,
      'users/owner/medical-documents/document/source.pdf',
      '123e4567-e89b-42d3-a456-426614174002',
      requestedCategory,
    );
    document.markAnalyzing();
    document.completeAnalysis(
      MedicalDocumentType.Prescription,
      [{ category: MedicalDocumentType.Prescription, confidence: 0.95 }],
      { [MedicalDocumentType.Prescription]: extraction },
      { provider: 'TEST' },
    );
    return document;
  }

  it('preserves uploader identity across owner changes and leaves unknown legacy provenance absent', () => {
    const document = analyzedDocument();
    document.uploadedBy!.name = 'Camila';
    const source = document.toPrimitives();
    const transferred = MedicalDocument.fromPrimitives({
      ...source,
      ownerId: 'recipient',
    });
    expect(transferred.uploadedBy).toEqual({
      id: document.ownerId,
      name: 'Camila',
      uploadedAt: source.createdAt,
    });
    expect(transferred.toPrimitives().uploadedBy).toEqual(source.uploadedBy);
    const { uploadedBy: omitted, ...legacy } = source;
    expect(omitted).toBeDefined();
    expect(
      MedicalDocument.fromPrimitives(legacy).toPrimitives(),
    ).not.toHaveProperty('uploadedBy');
  });

  it('moves an analyzed document to review pending', () => {
    const document = analyzedDocument();

    expect(document.status).toBe(MedicalDocumentStatus.ReviewPending);
    expect(document.extraction).toEqual(extraction);
    expect(document.classificationOutcome).toBe(
      MedicalDocumentClassificationOutcome.Match,
    );
    expect(document.version).toBe(1);
  });

  it('normalizes and persists the optional user description', () => {
    const document = MedicalDocument.create(
      'owner',
      [animalId],
      'document.pdf',
      'application/pdf',
      100,
      'document.pdf',
      'document-with-description',
      undefined,
      '  Control veterinario de agosto  ',
    );

    expect(document.description).toBe('Control veterinario de agosto');
    expect(document.toPrimitives().description).toBe(
      'Control veterinario de agosto',
    );
    expect(
      MedicalDocument.fromPrimitives(document.toPrimitives()).description,
    ).toBe('Control veterinario de agosto');
  });

  it('treats a blank description as absent and enforces its length', () => {
    const blank = MedicalDocument.create(
      'owner',
      [animalId],
      'document.pdf',
      'application/pdf',
      100,
      'document.pdf',
      'document-with-blank-description',
      undefined,
      '   ',
    );

    expect(blank.description).toBeUndefined();
    expect(() =>
      MedicalDocument.create(
        'owner',
        [animalId],
        'document.pdf',
        'application/pdf',
        100,
        'document.pdf',
        'document-with-long-description',
        undefined,
        'a'.repeat(501),
      ),
    ).toThrow('description cannot exceed 500 characters');
  });

  it('preserves the original extraction when corrected data is accepted', () => {
    const document = analyzedDocument();
    const correctedExtraction = {
      ...extraction,
      diagnoses: [{ id: 'diagnosis-1', name: 'Dermatitis atopica' }],
    };

    document.accept(
      1,
      MedicalDocumentType.Prescription,
      correctedExtraction,
      [
        {
          animalId,
          extractedItemIds: ['diagnosis-1', 'medication-1'],
        },
      ],
      documentLocations,
      documentCode,
    );

    expect(document.status).toBe(MedicalDocumentStatus.Accepted);
    expect(document.extraction).toEqual(extraction);
    expect(document.validatedExtraction).toEqual(correctedExtraction);
    expect(document.finalCategory).toBe(MedicalDocumentType.Prescription);
    expect(document.documentCode).toBe('F-57-01');
    expect(Object.keys(document.extractionsByCategory)).toEqual([
      MedicalDocumentType.Prescription,
    ]);
    expect(document.version).toBe(2);
  });

  it('rejects assignments containing unknown item IDs', () => {
    const document = analyzedDocument();

    expect(() =>
      document.accept(
        1,
        MedicalDocumentType.Prescription,
        extraction,
        [
          {
            animalId,
            extractedItemIds: ['unknown-item'],
          },
        ],
        documentLocations,
        documentCode,
      ),
    ).toThrow(InvalidArgumentError);
  });

  it.each([
    {
      requested: MedicalDocumentType.Prescription,
      detections: [MedicalDocumentType.Referral],
      expected: MedicalDocumentClassificationOutcome.Mismatch,
    },
    {
      requested: MedicalDocumentType.Prescription,
      detections: [MedicalDocumentType.Prescription],
      expected: MedicalDocumentClassificationOutcome.Match,
    },
    {
      requested: MedicalDocumentType.Prescription,
      detections: [
        MedicalDocumentType.Prescription,
        MedicalDocumentType.Referral,
      ],
      expected: MedicalDocumentClassificationOutcome.MatchWithAdditional,
    },
    {
      requested: undefined,
      detections: [MedicalDocumentType.Prescription],
      expected: MedicalDocumentClassificationOutcome.Detected,
    },
    {
      requested: undefined,
      detections: [
        MedicalDocumentType.Prescription,
        MedicalDocumentType.Referral,
      ],
      expected: MedicalDocumentClassificationOutcome.Multiple,
    },
    {
      requested: MedicalDocumentType.Prescription,
      detections: [],
      expected: MedicalDocumentClassificationOutcome.Unclassified,
    },
  ])(
    'resolves $expected from requested and detected categories',
    ({ requested, detections, expected }) => {
      const document = MedicalDocument.create(
        'owner',
        [animalId],
        'document.pdf',
        'application/pdf',
        100,
        'document.pdf',
        'document-id',
        requested,
      );
      const extractions = Object.fromEntries(
        detections.map((category) => [
          category,
          { ...extraction, documentType: category },
        ]),
      );
      document.markAnalyzing();
      document.completeAnalysis(
        detections[0],
        detections.map((category) => ({ category })),
        extractions,
        { provider: 'TEST' },
      );

      expect(document.classificationOutcome).toBe(expected);
    },
  );

  it('keeps AI detection independent from the requested category', () => {
    const createDocument = (requestedCategory?: MedicalDocumentType) => {
      const document = MedicalDocument.create(
        'owner',
        [animalId],
        'restaurant-menu.pdf',
        'application/pdf',
        100,
        `menu-${requestedCategory || 'general'}.pdf`,
        `document-${requestedCategory || 'general'}`,
        requestedCategory,
      );
      const otherExtraction: MedicalDocumentExtraction = {
        ...extraction,
        documentType: MedicalDocumentType.Other,
        diagnoses: [],
        medications: [],
      };
      document.markAnalyzing();
      document.completeAnalysis(
        undefined,
        [],
        { [MedicalDocumentType.Other]: otherExtraction },
        { provider: 'TEST' },
      );
      return document;
    };

    const generalUpload = createDocument();
    const prescriptionUpload = createDocument(MedicalDocumentType.Prescription);

    expect(prescriptionUpload.requestedCategory).toBe(
      MedicalDocumentType.Prescription,
    );
    expect(prescriptionUpload.primaryDetectedCategory).toBeUndefined();
    expect(prescriptionUpload.detectedCategories).toEqual(
      generalUpload.detectedCategories,
    );
    expect(prescriptionUpload.extractionsByCategory).toEqual(
      generalUpload.extractionsByCategory,
    );
    expect(prescriptionUpload.classificationOutcome).toBe(
      MedicalDocumentClassificationOutcome.Unclassified,
    );
  });

  it('allows the filing category to differ from the extraction category', () => {
    const document = analyzedDocument(undefined);
    const vaccinationLocations = [
      {
        animalId,
        storageKey:
          'users/owner/animals/animal/medical-documents/vaccination-cards/document/source.pdf',
      },
    ];

    document.accept(
      1,
      MedicalDocumentType.VaccinationCard,
      extraction,
      [{ animalId, extractedItemIds: ['diagnosis-1', 'medication-1'] }],
      vaccinationLocations,
    );

    expect(document.finalCategory).toBe(MedicalDocumentType.VaccinationCard);
    expect(document.validatedExtraction?.documentType).toBe(
      MedicalDocumentType.Prescription,
    );
    expect(document.validatedExtraction).toEqual(extraction);
    expect(Object.keys(document.extractionsByCategory)).toEqual([
      MedicalDocumentType.Prescription,
    ]);
    expect(document.documentLocations).toEqual(vaccinationLocations);

    const restored = MedicalDocument.fromPrimitives(document.toPrimitives());
    expect(restored.finalCategory).toBe(MedicalDocumentType.VaccinationCard);
    expect(restored.validatedExtraction?.documentType).toBe(
      MedicalDocumentType.Prescription,
    );
  });

  it('allows an unclassified extraction to be filed under a user category', () => {
    const document = MedicalDocument.create(
      'owner',
      [animalId],
      'unclassified.pdf',
      'application/pdf',
      100,
      'users/owner/medical-document-intake/document/source.pdf',
      'unclassified-document-id',
    );
    const otherExtraction: MedicalDocumentExtraction = {
      ...extraction,
      documentType: MedicalDocumentType.Other,
      diagnoses: [],
      medications: [],
      summary: 'Contenido no clasificado conservado para revision',
      additionalFields: { visibleLabel: 'Texto original' },
    };
    const prescriptionLocations = [
      {
        animalId,
        storageKey:
          'users/owner/animals/animal/medical-documents/prescriptions/document/source.pdf',
      },
    ];
    document.markAnalyzing();
    document.completeAnalysis(
      undefined,
      [],
      { [MedicalDocumentType.Other]: otherExtraction },
      { provider: 'TEST' },
    );

    document.accept(
      1,
      MedicalDocumentType.Prescription,
      otherExtraction,
      [{ animalId, extractedItemIds: [] }],
      prescriptionLocations,
      documentCode,
    );

    expect(document.finalCategory).toBe(MedicalDocumentType.Prescription);
    expect(document.validatedExtraction).toEqual(otherExtraction);
    expect(Object.keys(document.extractionsByCategory)).toEqual([
      MedicalDocumentType.Other,
    ]);
    expect(document.documentCode).toBe('F-57-01');
    expect(document.documentLocations).toEqual(prescriptionLocations);
  });

  it('validates accepted data against its own extraction category', () => {
    const document = analyzedDocument(undefined);
    const vaccinationExtraction: MedicalDocumentExtraction = {
      ...extraction,
      documentType: MedicalDocumentType.VaccinationCard,
      diagnoses: [],
      medications: [],
      vaccinations: [{ id: 'vaccination-1', name: 'Rabia' }],
    };

    expect(() =>
      document.accept(
        1,
        MedicalDocumentType.VaccinationCard,
        { ...vaccinationExtraction, medications: extraction.medications },
        [{ animalId, extractedItemIds: ['vaccination-1'] }],
        documentLocations,
      ),
    ).toThrow(InvalidArgumentError);

    document.accept(
      1,
      MedicalDocumentType.VaccinationCard,
      vaccinationExtraction,
      [{ animalId, extractedItemIds: ['vaccination-1'] }],
      documentLocations,
    );

    expect(document.finalCategory).toBe(MedicalDocumentType.VaccinationCard);
    expect(document.validatedExtraction).toEqual(vaccinationExtraction);
    expect(document.documentLocations).toEqual(documentLocations);
  });

  it('requires a matching code for categories with a consecutive', () => {
    const document = analyzedDocument();

    expect(() =>
      document.accept(
        1,
        MedicalDocumentType.Prescription,
        extraction,
        [{ animalId, extractedItemIds: ['diagnosis-1', 'medication-1'] }],
        documentLocations,
      ),
    ).toThrow('require a consecutive code');

    expect(() =>
      document.accept(
        1,
        MedicalDocumentType.Prescription,
        extraction,
        [{ animalId, extractedItemIds: ['diagnosis-1', 'medication-1'] }],
        documentLocations,
        { ...documentCode, value: 'O-57-01' },
      ),
    ).toThrow('must match PRESCRIPTION');
  });

  it('accepts metadata-only diagnostic images with an I consecutive', () => {
    const diagnosticExtraction: MedicalDocumentExtraction = {
      documentType: MedicalDocumentType.DiagnosticImage,
      patientHints: [],
      diagnoses: [],
      medications: [],
      vaccinations: [],
      medicalOrders: [],
      diagnosticImages: [
        {
          id: 'diagnostic-image-1',
          name: 'Image 3 of 4',
          modality: 'DX',
          marker: 'R',
        },
      ],
      additionalFields: {},
      warnings: [],
    };
    const document = MedicalDocument.create(
      '123e4567-e89b-42d3-a456-426614174001',
      [animalId],
      'radiografia.jpeg',
      'image/jpeg',
      100,
      'users/owner/medical-document-intake/document/radiografia.jpeg',
      '123e4567-e89b-42d3-a456-426614174003',
      MedicalDocumentType.DiagnosticImage,
    );
    document.markAnalyzing();
    document.completeAnalysis(
      MedicalDocumentType.DiagnosticImage,
      [{ category: MedicalDocumentType.DiagnosticImage, confidence: 0.96 }],
      { [MedicalDocumentType.DiagnosticImage]: diagnosticExtraction },
      { provider: 'TEST' },
    );

    document.accept(
      1,
      MedicalDocumentType.DiagnosticImage,
      diagnosticExtraction,
      [{ animalId, extractedItemIds: ['diagnostic-image-1'] }],
      [
        {
          animalId,
          storageKey:
            'users/owner/animals/animal/medical-documents/diagnostic-images/document/radiografia.jpeg',
        },
      ],
      { value: 'I-57-01', sequence: 1, countryCode: '57' },
    );

    expect(document.status).toBe(MedicalDocumentStatus.Accepted);
    expect(document.finalCategory).toBe(MedicalDocumentType.DiagnosticImage);
    expect(document.documentCode).toBe('I-57-01');
  });

  it('accepts laboratory results with an L consecutive and no clinical sections', () => {
    const laboratoryExtraction: MedicalDocumentExtraction = {
      documentType: MedicalDocumentType.LaboratoryResult,
      patientHints: [],
      diagnoses: [],
      medications: [],
      vaccinations: [],
      medicalOrders: [],
      diagnosticResults: [],
      laboratoryReport: {
        specimenType: 'Suero',
        reportedComments: ['Resultado confirmado por el laboratorio'],
      },
      laboratoryResults: [
        {
          id: 'laboratory-result-1',
          name: 'Creatinina',
          result: '1.7',
          unit: 'mg/dl',
          referenceRange: '0.5-1.5',
          flag: '*',
        },
      ],
      additionalFields: {},
      warnings: [],
    };
    const document = MedicalDocument.create(
      '123e4567-e89b-42d3-a456-426614174001',
      [animalId],
      'laboratorio.pdf',
      'application/pdf',
      100,
      'users/owner/medical-document-intake/document/laboratorio.pdf',
      '123e4567-e89b-42d3-a456-426614174004',
      MedicalDocumentType.LaboratoryResult,
    );
    document.markAnalyzing();
    document.completeAnalysis(
      MedicalDocumentType.LaboratoryResult,
      [{ category: MedicalDocumentType.LaboratoryResult, confidence: 0.97 }],
      { [MedicalDocumentType.LaboratoryResult]: laboratoryExtraction },
      { provider: 'TEST' },
    );

    document.accept(
      1,
      MedicalDocumentType.LaboratoryResult,
      laboratoryExtraction,
      [{ animalId, extractedItemIds: ['laboratory-result-1'] }],
      [
        {
          animalId,
          storageKey:
            'users/owner/animals/animal/medical-documents/laboratory-results/document/laboratorio.pdf',
        },
      ],
      { value: 'L-57-01', sequence: 1, countryCode: '57' },
    );

    expect(document.status).toBe(MedicalDocumentStatus.Accepted);
    expect(document.finalCategory).toBe(MedicalDocumentType.LaboratoryResult);
    expect(document.documentCode).toBe('L-57-01');
    expect(document.validatedExtraction?.diagnoses).toEqual([]);
    expect(document.validatedExtraction?.laboratoryResults?.[0]).toEqual(
      expect.objectContaining({ result: '1.7', flag: '*' }),
    );
  });

  it('reconstructs classification fields from a legacy extraction record', () => {
    const document = MedicalDocument.fromPrimitives({
      id: 'legacy-document',
      ownerId: 'owner',
      animalIds: [animalId],
      originalFileName: 'formula.pdf',
      mimeType: 'application/pdf',
      fileSize: 100,
      storageKey: 'legacy/source.pdf',
      status: MedicalDocumentStatus.ReviewPending,
      detectedCategories: [],
      extractionsByCategory: {},
      extraction,
      assignments: [],
      version: 1,
      createdAt: '2026-08-01T00:00:00.000Z',
      updatedAt: '2026-08-01T00:00:00.000Z',
    });

    expect(document.primaryDetectedCategory).toBe(
      MedicalDocumentType.Prescription,
    );
    expect(document.detectedCategories).toEqual([
      expect.objectContaining({ category: MedicalDocumentType.Prescription }),
    ]);
    expect(document.classificationOutcome).toBe(
      MedicalDocumentClassificationOutcome.Detected,
    );
    expect(document.extractionsByCategory).toEqual({
      [MedicalDocumentType.Prescription]: extraction,
    });
  });

  it('requires an independent extraction for every detected category', () => {
    const document = MedicalDocument.create(
      'owner',
      [animalId],
      'mixed.pdf',
      'application/pdf',
      100,
      'mixed.pdf',
    );
    document.markAnalyzing();

    expect(() =>
      document.completeAnalysis(
        MedicalDocumentType.Prescription,
        [
          { category: MedicalDocumentType.Prescription },
          { category: MedicalDocumentType.Referral },
        ],
        { [MedicalDocumentType.Prescription]: extraction },
        { provider: 'TEST' },
      ),
    ).toThrow(InvalidArgumentError);
  });

  it('persists PDF raster rescue progress across reconstruction', () => {
    const document = MedicalDocument.create(
      'owner',
      [animalId],
      'radiografia.pdf',
      'application/pdf',
      100,
      'intake/source.pdf',
    );
    document.markAnalyzing();
    document.beginPdfRasterRescue(
      {
        primaryDetectedCategory: MedicalDocumentType.ClinicalHistory,
        detectedCategories: [{ category: MedicalDocumentType.ClinicalHistory }],
        extractionsByCategory: {
          [MedicalDocumentType.ClinicalHistory]: {
            ...extraction,
            documentType: MedicalDocumentType.ClinicalHistory,
          },
        },
        providerMetadata: { provider: 'TEST' },
      },
      [1, 3],
      3,
    );
    document.recordPdfRasterRescuePage(undefined, true);

    const reconstructed = MedicalDocument.fromPrimitives(
      document.toPrimitives(),
    );

    expect(reconstructed.currentPdfRasterRescuePage).toBe(3);
    expect(reconstructed.pdfRasterRescue?.failedPageNumbers).toEqual([1]);
    expect(reconstructed.pdfRasterRescue?.totalPageCount).toBe(3);
  });

  it('persists the rejection reason and requires a comment for OTHER', () => {
    const document = analyzedDocument();

    expect(() =>
      document.reject(1, MedicalDocumentRejectionReason.Other),
    ).toThrow('required when the reason is OTHER');
    expect(document.status).toBe(MedicalDocumentStatus.ReviewPending);

    document.reject(
      1,
      MedicalDocumentRejectionReason.Other,
      '  La información no coincide con el archivo  ',
    );

    expect(document.status).toBe(MedicalDocumentStatus.Rejected);
    expect(document.rejectionReason).toBe(MedicalDocumentRejectionReason.Other);
    expect(document.rejectionComment).toBe(
      'La información no coincide con el archivo',
    );
  });

  it('keeps the replacement window anchored to the first acceptance', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-30T10:00:00.000Z'));
    try {
      const document = analyzedDocument();
      document.accept(
        1,
        MedicalDocumentType.Prescription,
        extraction,
        [{ animalId, extractedItemIds: ['diagnosis-1', 'medication-1'] }],
        documentLocations,
        documentCode,
      );

      expect(document.acceptedAt).toBe('2026-09-30T10:00:00.000Z');
      expect(document.replacementDeadline).toBe('2026-10-02T10:00:00.000Z');
      expect(document.canBeReplaced(new Date('2026-10-02T09:59:59.999Z'))).toBe(
        true,
      );
      expect(document.canBeReplaced(new Date('2026-10-02T10:00:00.000Z'))).toBe(
        false,
      );
    } finally {
      jest.useRealTimers();
    }
  });

  it('replaces accepted content without changing category, code, animals, or deadline', () => {
    jest.useFakeTimers().setSystemTime(new Date('2026-09-30T10:00:00.000Z'));
    try {
      const document = analyzedDocument();
      document.accept(
        1,
        MedicalDocumentType.Prescription,
        extraction,
        [{ animalId, extractedItemIds: ['diagnosis-1', 'medication-1'] }],
        documentLocations,
        documentCode,
      );
      const acceptedAt = document.acceptedAt;
      const replacementExtraction: MedicalDocumentExtraction = {
        ...extraction,
        diagnoses: [{ id: 'diagnosis-2', name: 'Alergia' }],
        medications: [],
      };
      const candidate = MedicalDocument.create(
        document.ownerId,
        [animalId],
        'formula-corregida.pdf',
        'application/pdf',
        200,
        'intake/replacement/source.pdf',
        'replacement-id',
        MedicalDocumentType.Prescription,
        undefined,
        document.id,
        document.documentGroupId,
      );
      candidate.markAnalyzing();
      candidate.completeAnalysis(
        MedicalDocumentType.Prescription,
        [{ category: MedicalDocumentType.Prescription }],
        { [MedicalDocumentType.Prescription]: replacementExtraction },
        { provider: 'TEST-REPLACEMENT' },
      );
      jest.setSystemTime(new Date('2026-10-01T10:00:00.000Z'));

      document.replaceAcceptedContent(
        2,
        candidate,
        MedicalDocumentType.Prescription,
        documentCode,
        replacementExtraction,
        { animalId, extractedItemIds: ['diagnosis-2'] },
        {
          animalId,
          storageKey: 'final/revisions/replacement-id/source.pdf',
        },
      );

      expect(document.originalFileName).toBe('formula-corregida.pdf');
      expect(document.uploadedBy).toEqual(candidate.uploadedBy);
      expect(document.validatedExtraction).toEqual(replacementExtraction);
      expect(document.finalCategory).toBe(MedicalDocumentType.Prescription);
      expect(document.documentCode).toBe('F-57-01');
      expect(document.animalIds).toEqual([animalId]);
      expect(document.acceptedAt).toBe(acceptedAt);
      expect(document.replacementDeadline).toBe('2026-10-02T10:00:00.000Z');
    } finally {
      jest.useRealTimers();
    }
  });

  it('removes only the selected animal association', () => {
    const secondAnimal = '123e4567-e89b-42d3-a456-426614174099';
    const document = analyzedDocument();
    document.animalIds.push(secondAnimal);
    document.accept(
      1,
      MedicalDocumentType.Prescription,
      extraction,
      [
        { animalId, extractedItemIds: ['diagnosis-1'] },
        { animalId: secondAnimal, extractedItemIds: ['medication-1'] },
      ],
      [
        documentLocations[0],
        { animalId: secondAnimal, storageKey: 'final/second/source.pdf' },
      ],
      documentCode,
    );

    document.removeFromAnimal(2, animalId);

    expect(document.animalIds).toEqual([secondAnimal]);
    expect(document.assignments).toEqual([
      { animalId: secondAnimal, extractedItemIds: ['medication-1'] },
    ]);
    expect(document.documentLocations).toEqual([
      { animalId: secondAnimal, storageKey: 'final/second/source.pdf' },
    ]);
  });

  it('keeps an unchanged vaccination reminder and drops it when the next dose changes on replacement', () => {
    const document = analyzedDocument();
    const vaccination: MedicalDocumentExtraction = {
      ...extraction,
      documentType: MedicalDocumentType.VaccinationCard,
      diagnoses: [],
      medications: [],
      vaccinations: [
        {
          id: 'rabies',
          name: 'Rabia',
          applicationDate: '2026-03-10',
          nextDoseDate: '2027-03-10',
        },
      ],
    };
    const assignment = { animalId, extractedItemIds: ['rabies'] };
    document.accept(
      1,
      MedicalDocumentType.VaccinationCard,
      vaccination,
      [assignment],
      documentLocations,
    );
    const settings = {
      animalId,
      vaccinationId: 'rabies',
      nextDoseDate: '2027-03-10',
      daysBefore: [7, 1],
      enabled: false,
    };
    document.vaccinationReminders = [settings];
    const replace = (reviewed: MedicalDocumentExtraction) => {
      const candidate = MedicalDocument.create(
        document.ownerId,
        [animalId],
        'vaccination.pdf',
        'application/pdf',
        100,
        'intake/replacement/source.pdf',
        undefined,
        MedicalDocumentType.VaccinationCard,
        undefined,
        document.id,
        document.documentGroupId,
      );
      candidate.markAnalyzing();
      candidate.completeAnalysis(
        MedicalDocumentType.VaccinationCard,
        [{ category: MedicalDocumentType.VaccinationCard }],
        { [MedicalDocumentType.VaccinationCard]: reviewed },
        { provider: 'TEST' },
      );
      document.replaceAcceptedContent(
        document.version,
        candidate,
        MedicalDocumentType.VaccinationCard,
        undefined,
        reviewed,
        assignment,
        documentLocations[0],
      );
    };
    replace(vaccination);
    expect(document.vaccinationReminders).toEqual([settings]);
    replace({
      ...vaccination,
      vaccinations: vaccination.vaccinations.map((vaccine) => ({
        ...vaccine,
        nextDoseDate: '2027-04-10',
      })),
    });
    expect(document.toPrimitives().vaccinationReminders).toEqual([]);
  });
});
