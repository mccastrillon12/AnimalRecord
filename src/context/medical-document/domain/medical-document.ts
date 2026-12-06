import { v4 as uuidv4 } from 'uuid';
import { ConflictError } from '../../shared/domain/errors/ConflictError';
import { InvalidArgumentError } from '../../shared/domain/errors/InvalidArgumentError';
import { ResourceNotFoundError } from '../../shared/domain/errors/ResourceNotFoundError';
import {
  type VaccinationReminderSettings,
  vaccinationReminderDueDays,
} from './vaccination-reminder-settings';

export enum MedicalDocumentType {
  Prescription = 'PRESCRIPTION',
  MedicalOrder = 'MEDICAL_ORDER',
  Referral = 'REFERRAL',
  VaccinationCard = 'VACCINATION_CARD',
  ClinicalHistory = 'CLINICAL_HISTORY',
  DiagnosticImage = 'DIAGNOSTIC_IMAGE',
  LaboratoryResult = 'LABORATORY_RESULT',
  Other = 'OTHER',
}

const MEDICAL_DOCUMENT_CODE_PREFIXES: Partial<
  Record<MedicalDocumentType, string>
> = {
  [MedicalDocumentType.Prescription]: 'F',
  [MedicalDocumentType.MedicalOrder]: 'O',
  [MedicalDocumentType.Referral]: 'R',
  [MedicalDocumentType.ClinicalHistory]: 'H',
  [MedicalDocumentType.DiagnosticImage]: 'I',
  [MedicalDocumentType.LaboratoryResult]: 'L',
};

export function medicalDocumentCodePrefix(
  category: MedicalDocumentType,
): string | undefined {
  return MEDICAL_DOCUMENT_CODE_PREFIXES[category];
}

export type MedicalDocumentCode = {
  value: string;
  sequence: number;
  countryCode: string;
};

export enum MedicalDocumentClassificationOutcome {
  Match = 'MATCH',
  Mismatch = 'MISMATCH',
  MatchWithAdditional = 'MATCH_WITH_ADDITIONAL',
  Multiple = 'MULTIPLE',
  Detected = 'DETECTED',
  Unclassified = 'UNCLASSIFIED',
}

export enum MedicalDocumentStatus {
  PendingUpload = 'PENDING_UPLOAD',
  Analyzing = 'ANALYZING',
  ReviewPending = 'REVIEW_PENDING',
  Accepted = 'ACCEPTED',
  Rejected = 'REJECTED',
  Failed = 'FAILED',
}

export enum MedicalDocumentRejectionReason {
  IncorrectInformation = 'INCORRECT_INFORMATION',
  WrongAnimal = 'WRONG_ANIMAL',
  Other = 'OTHER',
}

export const MEDICAL_DOCUMENT_REPLACEMENT_WINDOW_MS = 48 * 60 * 60 * 1000;

export type ExtractionSource = {
  page?: number;
  text?: string;
};

export type ExtractedItem = {
  id: string;
  confidence?: number;
  source?: ExtractionSource;
};

export type ExtractedDiagnosis = ExtractedItem & {
  name: string;
  code?: string;
  notes?: string;
};

export type ExtractedMedication = ExtractedItem & {
  name: string;
  activeIngredient?: string;
  presentation?: string;
  dose?: string;
  route?: string;
  frequency?: string;
  duration?: string;
  instructions?: string;
};

export type ExtractedVaccination = ExtractedItem & {
  name: string;
  diseasesCovered?: string[];
  brand?: string;
  manufacturer?: string;
  vaccineType?: string;
  lot?: string;
  lotExpirationDate?: string;
  applicationDate?: string;
  nextDoseDate?: string;
  route?: string;
  applicationSite?: string;
  tagNumber?: string;
  veterinarian?: string;
};

export type ExtractedMedicalOrder = ExtractedItem & {
  name: string;
  orderType?: string;
  instructions?: string;
  priority?: string;
};

export type ExtractedDiagnosticResult = ExtractedItem & {
  name: string;
  date?: string;
  result?: string;
  interpretation?: string;
  status?: string;
};

export type ExtractedDiagnosticImage = ExtractedItem & {
  name: string;
  modality?: string;
  studyDate?: string;
  studyTime?: string;
  studyDescription?: string;
  bodyRegion?: string;
  projection?: string;
  laterality?: string;
  marker?: string;
  seriesNumber?: string;
  imageNumber?: string;
  accessionNumber?: string;
  calibrationStatus?: string;
  reportedTechnique?: string;
  reportedFindings?: string;
  reportedConclusion?: string;
  reportedDiagnosis?: string;
};

export type ExtractedLaboratoryResult = ExtractedItem & {
  name: string;
  panel?: string;
  result?: string;
  unit?: string;
  referenceRange?: string;
  flag?: string;
  method?: string;
  technicalDetails?: string;
};

export type ExtractedLaboratoryReport = {
  reportNumber?: string;
  orderNumber?: string;
  specimenType?: string;
  specimenStatus?: string;
  collectionDate?: string;
  receivedDate?: string;
  reportDate?: string;
  analysisDate?: string;
  methods?: string[];
  equipment?: string[];
  analysts?: string[];
  reviewers?: string[];
  reportedComments?: string[];
  confidence?: number;
  source?: ExtractionSource;
};

export type ExtractedClinicalHistory = {
  reasonForConsultation?: string;
  anamnesis?: string;
  physicalExam?: string;
  vitalSigns?: string[];
  clinicalFindings?: string[];
  evolution?: string;
  treatmentPlan?: string;
  recommendations?: string[];
  followUp?: string;
  prognosis?: string;
  confidence?: number;
  source?: ExtractionSource;
};

export type ExtractedReferral = {
  reason?: string;
  destination?: string;
  specialty?: string;
  clinicalSummary?: string;
  confidence?: number;
  source?: ExtractionSource;
};

export type ExtractedPatient = {
  name?: string;
  identifier?: string;
  species?: string;
  breed?: string;
  sex?: string;
  color?: string;
  size?: string;
  reproductiveStatus?: string;
  age?: string;
  birthDate?: string;
  weight?: string;
  microchip?: string;
};

export type ExtractedOwner = {
  name?: string;
  identification?: string;
  phone?: string;
  email?: string;
  address?: string;
};

export type MedicalDocumentExtraction = {
  documentType: MedicalDocumentType;
  documentTypeConfidence?: number;
  /** @deprecated Historical AI-authored summary. New analyses leave it empty. */
  summary?: string;
  reportedSummary?: string;
  reportedRecommendations?: string;
  reportedObservations?: string;
  documentDate?: string;
  issuer?: {
    name?: string;
    clinic?: string;
    professionalId?: string;
  };
  patient?: ExtractedPatient;
  owner?: ExtractedOwner;
  patientHints: string[];
  diagnoses: ExtractedDiagnosis[];
  medications: ExtractedMedication[];
  vaccinations: ExtractedVaccination[];
  medicalOrders: ExtractedMedicalOrder[];
  clinicalHistory?: ExtractedClinicalHistory;
  diagnosticResults?: ExtractedDiagnosticResult[];
  diagnosticImages?: ExtractedDiagnosticImage[];
  laboratoryReport?: ExtractedLaboratoryReport;
  laboratoryResults?: ExtractedLaboratoryResult[];
  referral?: ExtractedReferral;
  additionalFields: Record<string, unknown>;
  warnings: string[];
};

export type MedicalDocumentDetectedCategory = {
  category: MedicalDocumentType;
  confidence?: number;
  pageStart?: number;
  pageEnd?: number;
  summary?: string;
  evidence?: string;
};

export type MedicalDocumentExtractionsByCategory = Partial<
  Record<MedicalDocumentType, MedicalDocumentExtraction>
>;

export type MedicalDocumentAssignment = {
  animalId: string;
  extractedItemIds: string[];
};

export type MedicalDocumentLocation = {
  animalId: string;
  storageKey: string;
};

export type MedicalDocumentProviderMetadata = {
  provider: string;
  segmentCount?: number;
  matchedBlueprintArn?: string;
  matchedBlueprintName?: string;
  matchedBlueprintVersion?: string;
  matchConfidence?: number;
};

export type MedicalDocumentAnalysisSnapshot = {
  primaryDetectedCategory?: MedicalDocumentType;
  detectedCategories: MedicalDocumentDetectedCategory[];
  extractionsByCategory: MedicalDocumentExtractionsByCategory;
  providerMetadata: MedicalDocumentProviderMetadata;
};

export type MedicalDocumentPdfRasterRescuePage = {
  pageNumber: number;
  analysis: MedicalDocumentAnalysisSnapshot;
};

export type MedicalDocumentPdfRasterRescueState = {
  originalAnalysis: MedicalDocumentAnalysisSnapshot;
  pageNumbers: number[];
  currentPageIndex: number;
  totalPageCount: number;
  diagnosticPages: MedicalDocumentPdfRasterRescuePage[];
  failedPageNumbers: number[];
};

export interface MedicalDocumentUploaderNames {
  findName(id: string): Promise<string | undefined>;
}
export type MedicalDocumentUploader = {
  id: string;
  name?: string;
  uploadedAt: string;
};
export type MedicalDocumentPrimitiveType = {
  id: string;
  ownerId: string;
  uploadedBy?: MedicalDocumentUploader;
  animalIds: string[];
  originalFileName: string;
  description?: string;
  mimeType: string;
  fileSize: number;
  /** Legacy source key retained while older records are still readable. */
  storageKey: string;
  temporaryStorageKey?: string;
  documentLocations?: MedicalDocumentLocation[];
  status: MedicalDocumentStatus;
  requestedCategory?: MedicalDocumentType;
  primaryDetectedCategory?: MedicalDocumentType;
  detectedCategories: MedicalDocumentDetectedCategory[];
  classificationOutcome?: MedicalDocumentClassificationOutcome;
  extractionsByCategory: MedicalDocumentExtractionsByCategory;
  finalCategory?: MedicalDocumentType;
  documentCode?: string;
  documentSequence?: number;
  documentCountryCode?: string;
  /** Legacy field used only while reading records created before categorization. */
  extraction?: MedicalDocumentExtraction;
  validatedExtraction?: MedicalDocumentExtraction;
  assignments: MedicalDocumentAssignment[];
  vaccinationReminders?: VaccinationReminderSettings[];
  vaccinationReminderDueDays?: string[];
  providerMetadata?: MedicalDocumentProviderMetadata;
  pdfRasterRescue?: MedicalDocumentPdfRasterRescueState;
  analysisInvocationArn?: string;
  analysisOutputUri?: string;
  failureReason?: string;
  rejectionReason?: MedicalDocumentRejectionReason;
  rejectionComment?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  acceptedAt?: string;
  replacementOfDocumentId?: string;
  documentGroupId?: string;
};

export class MedicalDocument {
  constructor(
    public readonly id: string,
    public readonly ownerId: string,
    public readonly animalIds: string[],
    public originalFileName: string,
    public mimeType: string,
    public fileSize: number,
    public storageKey: string,
    public temporaryStorageKey: string | undefined,
    public documentLocations: MedicalDocumentLocation[],
    public status: MedicalDocumentStatus,
    public readonly requestedCategory: MedicalDocumentType | undefined,
    public primaryDetectedCategory: MedicalDocumentType | undefined,
    public detectedCategories: MedicalDocumentDetectedCategory[],
    public classificationOutcome:
      | MedicalDocumentClassificationOutcome
      | undefined,
    public extractionsByCategory: MedicalDocumentExtractionsByCategory,
    public finalCategory: MedicalDocumentType | undefined,
    public documentCode: string | undefined,
    public documentSequence: number | undefined,
    public documentCountryCode: string | undefined,
    public validatedExtraction: MedicalDocumentExtraction | undefined,
    public assignments: MedicalDocumentAssignment[],
    public providerMetadata: MedicalDocumentProviderMetadata | undefined,
    public pdfRasterRescue: MedicalDocumentPdfRasterRescueState | undefined,
    public analysisInvocationArn: string | undefined,
    public analysisOutputUri: string | undefined,
    public failureReason: string | undefined,
    public rejectionReason: MedicalDocumentRejectionReason | undefined,
    public rejectionComment: string | undefined,
    public version: number,
    public readonly createdAt: string,
    public updatedAt: string,
    public reviewedAt?: string,
    public description?: string,
    public acceptedAt?: string,
    public readonly replacementOfDocumentId?: string,
    public readonly documentGroupId: string = id,
    public uploadedBy?: MedicalDocumentUploader,
    public vaccinationReminders?: VaccinationReminderSettings[],
  ) {}

  static create(
    ownerId: string,
    animalIds: string[],
    originalFileName: string,
    mimeType: string,
    fileSize: number,
    storageKey: string,
    id: string = uuidv4(),
    requestedCategory?: MedicalDocumentType,
    description?: string,
    replacementOfDocumentId?: string,
    documentGroupId: string = id,
  ): MedicalDocument {
    if (animalIds.length === 0) {
      throw new InvalidArgumentError('At least one animal is required');
    }

    const normalizedDescription = description?.trim() || undefined;
    if (normalizedDescription && normalizedDescription.length > 500) {
      throw new InvalidArgumentError(
        'The document description cannot exceed 500 characters',
      );
    }

    const now = new Date().toISOString();
    return new MedicalDocument(
      id,
      ownerId,
      [...new Set(animalIds)],
      originalFileName,
      mimeType,
      fileSize,
      storageKey,
      storageKey,
      [],
      MedicalDocumentStatus.PendingUpload,
      requestedCategory,
      undefined,
      [],
      undefined,
      {},
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      [],
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      1,
      now,
      now,
      undefined,
      normalizedDescription,
      undefined,
      replacementOfDocumentId,
      documentGroupId,
      { id: ownerId, uploadedAt: now },
    );
  }

  markAnalyzing(): void {
    this.ensureStatus(MedicalDocumentStatus.PendingUpload);
    this.status = MedicalDocumentStatus.Analyzing;
    this.touch();
  }

  registerAnalysisJob(invocationArn: string, outputUri: string): void {
    this.ensureStatus(MedicalDocumentStatus.Analyzing);
    if (!invocationArn.trim() || !outputUri.trim()) {
      throw new InvalidArgumentError(
        'Analysis invocation ARN and output URI are required',
      );
    }
    this.analysisInvocationArn = invocationArn;
    this.analysisOutputUri = outputUri;
    this.touch();
  }

  completeAnalysis(
    primaryDetectedCategory: MedicalDocumentType | undefined,
    detectedCategories: MedicalDocumentDetectedCategory[],
    extractionsByCategory: MedicalDocumentExtractionsByCategory,
    providerMetadata: MedicalDocumentProviderMetadata,
  ): void {
    this.ensureStatus(MedicalDocumentStatus.Analyzing);
    this.validateAnalysis(
      primaryDetectedCategory,
      detectedCategories,
      extractionsByCategory,
    );
    this.primaryDetectedCategory = primaryDetectedCategory;
    this.detectedCategories = detectedCategories.map((detection) => ({
      ...detection,
    }));
    this.classificationOutcome =
      this.resolveClassificationOutcome(detectedCategories);
    this.extractionsByCategory = { ...extractionsByCategory };
    this.providerMetadata = providerMetadata;
    this.pdfRasterRescue = undefined;
    this.failureReason = undefined;
    this.status = MedicalDocumentStatus.ReviewPending;
    this.touch();
  }

  fail(reason: string): void {
    if (
      [MedicalDocumentStatus.Accepted, MedicalDocumentStatus.Rejected].includes(
        this.status,
      )
    ) {
      throw new ConflictError(
        `Cannot fail a document in status ${this.status}`,
      );
    }
    this.status = MedicalDocumentStatus.Failed;
    this.failureReason = reason;
    this.touch();
  }

  accept(
    expectedVersion: number,
    finalCategory: MedicalDocumentType,
    extraction: MedicalDocumentExtraction,
    assignments: MedicalDocumentAssignment[],
    documentLocations: MedicalDocumentLocation[],
    documentCode?: MedicalDocumentCode,
  ): void {
    this.validateAcceptance(expectedVersion, extraction, assignments);
    this.validateDocumentLocations(documentLocations);
    this.validateDocumentCode(finalCategory, documentCode);

    const extractionCategory = extraction.documentType;
    const originalExtraction = this.extractionsByCategory[extractionCategory];
    this.finalCategory = finalCategory;
    this.documentCode = documentCode?.value;
    this.documentSequence = documentCode?.sequence;
    this.documentCountryCode = documentCode?.countryCode;
    this.validatedExtraction = extraction;
    this.extractionsByCategory = {
      [extractionCategory]: originalExtraction || extraction,
    };
    this.assignments = assignments.map((assignment) => ({
      animalId: assignment.animalId,
      extractedItemIds: [...new Set(assignment.extractedItemIds)],
    }));
    this.documentLocations = documentLocations.map((location) => ({
      ...location,
    }));
    this.storageKey = this.documentLocations[0].storageKey;
    this.status = MedicalDocumentStatus.Accepted;
    const now = new Date().toISOString();
    this.reviewedAt = now;
    this.acceptedAt ??= now;
    this.version += 1;
    this.touch();
  }

  retainOnlyAnimalForAcceptance(animalId: string): void {
    this.ensureStatus(MedicalDocumentStatus.ReviewPending);
    if (!this.animalIds.includes(animalId)) {
      throw new InvalidArgumentError(
        'The animal is not associated with this analysis',
      );
    }
    this.animalIds.splice(0, this.animalIds.length, animalId);
  }

  createAcceptedCopyForAnimal(
    animalId: string,
    finalCategory: MedicalDocumentType,
    extraction: MedicalDocumentExtraction,
    assignment: MedicalDocumentAssignment,
    location: MedicalDocumentLocation,
    documentCode?: MedicalDocumentCode,
    id: string = uuidv4(),
  ): MedicalDocument {
    this.ensureStatus(MedicalDocumentStatus.ReviewPending);
    if (
      !this.animalIds.includes(animalId) ||
      assignment.animalId !== animalId ||
      location.animalId !== animalId
    ) {
      throw new InvalidArgumentError(
        'The accepted copy must belong to one analyzed animal',
      );
    }
    this.validateExtractionShape(extraction);
    this.validateAssignments([assignment], extraction, [animalId]);
    this.validateDocumentCode(finalCategory, documentCode);
    const now = new Date().toISOString();
    const extractionCategory = extraction.documentType;

    return new MedicalDocument(
      id,
      this.ownerId,
      [animalId],
      this.originalFileName,
      this.mimeType,
      this.fileSize,
      location.storageKey,
      undefined,
      [{ ...location }],
      MedicalDocumentStatus.Accepted,
      this.requestedCategory,
      this.primaryDetectedCategory,
      this.detectedCategories.map((detection) => ({ ...detection })),
      this.classificationOutcome,
      {
        [extractionCategory]:
          this.extractionsByCategory[extractionCategory] || extraction,
      },
      finalCategory,
      documentCode?.value,
      documentCode?.sequence,
      documentCode?.countryCode,
      extraction,
      [
        {
          animalId,
          extractedItemIds: [...new Set(assignment.extractedItemIds)],
        },
      ],
      this.providerMetadata,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      this.version + 1,
      this.createdAt,
      now,
      now,
      this.description,
      now,
      undefined,
      this.documentGroupId,
      this.uploadedBy ? { ...this.uploadedBy } : undefined,
    );
  }

  createAcceptedSiblingForAnimal(
    animalId: string,
    documentCode?: MedicalDocumentCode,
    id: string = uuidv4(),
  ): MedicalDocument {
    this.ensureStatus(MedicalDocumentStatus.Accepted);
    const assignment = this.assignments.find(
      (candidate) => candidate.animalId === animalId,
    );
    const location = this.documentLocations.find(
      (candidate) => candidate.animalId === animalId,
    );
    if (!assignment || !location || !this.validatedExtraction) {
      throw new InvalidArgumentError(
        'The accepted document has incomplete per-animal data',
      );
    }
    this.validateDocumentCode(this.finalCategory!, documentCode);

    return new MedicalDocument(
      id,
      this.ownerId,
      [animalId],
      this.originalFileName,
      this.mimeType,
      this.fileSize,
      location.storageKey,
      undefined,
      [{ ...location }],
      MedicalDocumentStatus.Accepted,
      this.requestedCategory,
      this.primaryDetectedCategory,
      this.detectedCategories.map((detection) => ({ ...detection })),
      this.classificationOutcome,
      { ...this.extractionsByCategory },
      this.finalCategory,
      documentCode?.value,
      documentCode?.sequence,
      documentCode?.countryCode,
      this.validatedExtraction,
      [
        {
          animalId,
          extractedItemIds: [...assignment.extractedItemIds],
        },
      ],
      this.providerMetadata,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      this.version,
      this.createdAt,
      this.updatedAt,
      this.reviewedAt,
      this.description,
      this.acceptedAt,
      undefined,
      this.documentGroupId,
      this.uploadedBy ? { ...this.uploadedBy } : undefined,
      this.vaccinationReminders?.filter(
        (reminder) => reminder.animalId === animalId,
      ),
    );
  }

  retainOnlyAcceptedAnimal(expectedVersion: number, animalId: string): void {
    this.ensureVersion(expectedVersion);
    this.ensureStatus(MedicalDocumentStatus.Accepted);
    if (!this.animalIds.includes(animalId)) {
      throw new InvalidArgumentError(
        'The animal is not associated with this document',
      );
    }
    this.animalIds.splice(0, this.animalIds.length, animalId);
    this.vaccinationReminders = this.vaccinationReminders?.filter(
      (reminder) => reminder.animalId === animalId,
    );
    this.assignments = this.assignments.filter(
      (assignment) => assignment.animalId === animalId,
    );
    this.documentLocations = this.documentLocations.filter(
      (location) => location.animalId === animalId,
    );
    this.storageKey = this.documentLocations[0]?.storageKey || this.storageKey;
    this.version += 1;
    this.touch();
  }

  assertReplacementAllowed(at: Date = new Date()): void {
    this.ensureStatus(MedicalDocumentStatus.Accepted);
    const acceptedAt = this.acceptedAt || this.reviewedAt;
    if (!acceptedAt) {
      throw new ConflictError(
        'The accepted document has no acceptance timestamp',
      );
    }
    if (
      at.getTime() >=
      new Date(acceptedAt).getTime() + MEDICAL_DOCUMENT_REPLACEMENT_WINDOW_MS
    ) {
      throw new ConflictError(
        'The 48-hour document replacement window has expired',
      );
    }
  }

  canBeReplaced(at: Date = new Date()): boolean {
    try {
      this.assertReplacementAllowed(at);
      return true;
    } catch {
      return false;
    }
  }

  get replacementDeadline(): string | undefined {
    const acceptedAt = this.acceptedAt || this.reviewedAt;
    if (!acceptedAt) return undefined;
    return new Date(
      new Date(acceptedAt).getTime() + MEDICAL_DOCUMENT_REPLACEMENT_WINDOW_MS,
    ).toISOString();
  }

  replaceAcceptedContent(
    expectedVersion: number,
    candidate: MedicalDocument,
    finalCategory: MedicalDocumentType,
    documentCode: MedicalDocumentCode | undefined,
    extraction: MedicalDocumentExtraction,
    assignment: MedicalDocumentAssignment,
    documentLocation: MedicalDocumentLocation,
  ): void {
    this.ensureVersion(expectedVersion);
    this.assertReplacementAllowed();
    candidate.ensureStatus(MedicalDocumentStatus.ReviewPending);
    this.validateExtractionShape(extraction);
    this.validateAssignments([assignment], extraction);
    if (candidate.documentGroupId !== this.documentGroupId) {
      throw new InvalidArgumentError(
        'The analysis candidate does not belong to this document group',
      );
    }
    const animalId = this.animalIds[0];
    if (!animalId || !candidate.animalIds.includes(animalId)) {
      throw new ConflictError(
        'The replacement candidate does not include this animal',
      );
    }
    this.validateDocumentLocations([documentLocation]);
    this.validateDocumentCode(finalCategory, documentCode);

    this.vaccinationReminders = this.vaccinationReminders?.filter(
      (reminder) => {
        if (
          finalCategory !== MedicalDocumentType.VaccinationCard ||
          reminder.animalId !== animalId ||
          !assignment.extractedItemIds.includes(reminder.vaccinationId)
        )
          return false;
        const before = this.validatedExtraction?.vaccinations.find(
          ({ id }) => id === reminder.vaccinationId,
        );
        const after = extraction.vaccinations.find(
          ({ id }) => id === reminder.vaccinationId,
        );
        return (
          !!before &&
          !!after &&
          before.name === after.name &&
          before.applicationDate === after.applicationDate &&
          after.nextDoseDate === reminder.nextDoseDate
        );
      },
    );
    this.originalFileName = candidate.originalFileName;
    this.uploadedBy = candidate.uploadedBy
      ? { ...candidate.uploadedBy }
      : undefined;
    this.mimeType = candidate.mimeType;
    this.fileSize = candidate.fileSize;
    this.storageKey = documentLocation.storageKey;
    this.description = candidate.description;
    this.primaryDetectedCategory = candidate.primaryDetectedCategory;
    this.detectedCategories = candidate.detectedCategories.map((detection) => ({
      ...detection,
    }));
    this.classificationOutcome = candidate.classificationOutcome;
    this.providerMetadata = candidate.providerMetadata;
    this.pdfRasterRescue = undefined;
    this.failureReason = undefined;
    this.finalCategory = finalCategory;
    this.documentCode = documentCode?.value;
    this.documentSequence = documentCode?.sequence;
    this.documentCountryCode = documentCode?.countryCode;
    this.validatedExtraction = extraction;
    this.extractionsByCategory = {
      [extraction.documentType]:
        candidate.extractionsByCategory[extraction.documentType] || extraction,
    };
    this.assignments = [
      {
        animalId: assignment.animalId,
        extractedItemIds: [...new Set(assignment.extractedItemIds)],
      },
    ];
    this.documentLocations = [{ ...documentLocation }];
    this.reviewedAt = new Date().toISOString();
    this.version += 1;
    this.touch();
  }

  removeFromAnimal(expectedVersion: number, animalId: string): void {
    this.ensureVersion(expectedVersion);
    this.ensureStatus(MedicalDocumentStatus.Accepted);
    const animalIndex = this.animalIds.indexOf(animalId);
    if (animalIndex < 0) {
      throw new InvalidArgumentError(
        'The document is not associated with this animal',
      );
    }
    this.animalIds.splice(animalIndex, 1);
    this.vaccinationReminders = this.vaccinationReminders?.filter(
      (reminder) => reminder.animalId !== animalId,
    );
    this.assignments = this.assignments.filter(
      (assignment) => assignment.animalId !== animalId,
    );
    this.documentLocations = this.documentLocations.filter(
      (location) => location.animalId !== animalId,
    );
    this.version += 1;
    this.touch();
  }

  validateAcceptance(
    expectedVersion: number,
    extraction: MedicalDocumentExtraction,
    assignments: MedicalDocumentAssignment[],
  ): void {
    this.ensureVersion(expectedVersion);
    this.ensureStatus(MedicalDocumentStatus.ReviewPending);
    this.validateExtractionShape(extraction);
    this.validateAssignments(assignments, extraction);
  }

  setVaccinationReminderEnabled(
    expectedVersion: number,
    vaccinationId: string,
    enabled: boolean,
  ): boolean {
    this.ensureStatus(MedicalDocumentStatus.Accepted);
    this.ensureVersion(expectedVersion);
    const reminder =
      this.animalIds.length === 1 &&
      this.finalCategory === MedicalDocumentType.VaccinationCard &&
      this.vaccinationReminders?.find(
        (entry) =>
          entry.animalId === this.animalIds[0] &&
          entry.vaccinationId === vaccinationId,
      );
    if (!reminder)
      throw new ResourceNotFoundError(
        'The vaccination reminder is not configured',
      );
    if (reminder.enabled === enabled) return false;
    reminder.enabled = enabled;
    this.version += 1;
    this.touch();
    return true;
  }

  clearTemporaryStorage(): void {
    if (!this.temporaryStorageKey) return;
    this.temporaryStorageKey = undefined;
    this.touch();
  }

  clearAnalysisJob(): void {
    if (!this.analysisInvocationArn && !this.analysisOutputUri) return;
    this.analysisInvocationArn = undefined;
    this.analysisOutputUri = undefined;
    this.touch();
  }

  beginPdfRasterRescue(
    originalAnalysis: MedicalDocumentAnalysisSnapshot,
    pageNumbers: number[],
    totalPageCount: number,
  ): void {
    this.ensureStatus(MedicalDocumentStatus.Analyzing);
    if (
      pageNumbers.length === 0 ||
      pageNumbers.some(
        (pageNumber) =>
          !Number.isSafeInteger(pageNumber) ||
          pageNumber < 1 ||
          pageNumber > totalPageCount,
      )
    ) {
      throw new InvalidArgumentError('PDF raster rescue pages are invalid');
    }
    this.pdfRasterRescue = {
      originalAnalysis,
      pageNumbers: [...new Set(pageNumbers)],
      currentPageIndex: 0,
      totalPageCount,
      diagnosticPages: [],
      failedPageNumbers: [],
    };
    this.touch();
  }

  recordPdfRasterRescuePage(
    analysis?: MedicalDocumentAnalysisSnapshot,
    failed = false,
  ): number | undefined {
    this.ensureStatus(MedicalDocumentStatus.Analyzing);
    const rescue = this.pdfRasterRescue;
    if (!rescue) {
      throw new ConflictError('PDF raster rescue is not active');
    }
    const pageNumber = rescue.pageNumbers[rescue.currentPageIndex];
    if (pageNumber === undefined) {
      throw new ConflictError('PDF raster rescue has no current page');
    }
    if (analysis) {
      rescue.diagnosticPages.push({ pageNumber, analysis });
    }
    if (failed && !rescue.failedPageNumbers.includes(pageNumber)) {
      rescue.failedPageNumbers.push(pageNumber);
    }
    rescue.currentPageIndex += 1;
    this.touch();
    return rescue.pageNumbers[rescue.currentPageIndex];
  }

  get currentPdfRasterRescuePage(): number | undefined {
    return this.pdfRasterRescue?.pageNumbers[
      this.pdfRasterRescue.currentPageIndex
    ];
  }

  reject(
    expectedVersion: number,
    rejectionReason: MedicalDocumentRejectionReason,
    rejectionComment?: string,
  ): void {
    this.ensureVersion(expectedVersion);
    this.ensureStatus(MedicalDocumentStatus.ReviewPending);
    const normalizedComment = rejectionComment?.trim() || undefined;
    if (
      rejectionReason === MedicalDocumentRejectionReason.Other &&
      !normalizedComment
    ) {
      throw new InvalidArgumentError(
        'A rejection comment is required when the reason is OTHER',
      );
    }
    if ((normalizedComment?.length || 0) > 500) {
      throw new InvalidArgumentError(
        'The rejection comment cannot exceed 500 characters',
      );
    }
    this.rejectionReason = rejectionReason;
    this.rejectionComment = normalizedComment;
    this.status = MedicalDocumentStatus.Rejected;
    this.reviewedAt = new Date().toISOString();
    this.version += 1;
    this.touch();
  }

  discardReplacement(expectedVersion: number): void {
    this.ensureVersion(expectedVersion);
    if (!this.replacementOfDocumentId) {
      throw new ConflictError('The document is not a replacement candidate');
    }
    if (
      [MedicalDocumentStatus.Accepted, MedicalDocumentStatus.Rejected].includes(
        this.status,
      )
    ) {
      throw new ConflictError(
        `Cannot discard a replacement candidate in status ${this.status}`,
      );
    }
    this.status = MedicalDocumentStatus.Rejected;
    this.reviewedAt = new Date().toISOString();
    this.version += 1;
    this.touch();
  }

  toPrimitives(): MedicalDocumentPrimitiveType {
    return {
      id: this.id,
      ownerId: this.ownerId,
      ...(this.uploadedBy ? { uploadedBy: { ...this.uploadedBy } } : {}),
      animalIds: this.animalIds,
      originalFileName: this.originalFileName,
      description: this.description,
      mimeType: this.mimeType,
      fileSize: this.fileSize,
      storageKey: this.storageKey,
      temporaryStorageKey: this.temporaryStorageKey,
      documentLocations: this.documentLocations,
      status: this.status,
      requestedCategory: this.requestedCategory,
      primaryDetectedCategory: this.primaryDetectedCategory,
      detectedCategories: this.detectedCategories,
      classificationOutcome: this.classificationOutcome,
      extractionsByCategory: this.extractionsByCategory,
      finalCategory: this.finalCategory,
      documentCode: this.documentCode,
      documentSequence: this.documentSequence,
      documentCountryCode: this.documentCountryCode,
      validatedExtraction: this.validatedExtraction,
      assignments: this.assignments,
      ...(this.vaccinationReminders && {
        vaccinationReminders: this.vaccinationReminders,
        vaccinationReminderDueDays: vaccinationReminderDueDays(
          this.vaccinationReminders,
        ),
      }),
      providerMetadata: this.providerMetadata,
      pdfRasterRescue: this.pdfRasterRescue,
      analysisInvocationArn: this.analysisInvocationArn,
      analysisOutputUri: this.analysisOutputUri,
      failureReason: this.failureReason,
      rejectionReason: this.rejectionReason,
      rejectionComment: this.rejectionComment,
      version: this.version,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
      reviewedAt: this.reviewedAt,
      acceptedAt: this.acceptedAt,
      replacementOfDocumentId: this.replacementOfDocumentId,
      documentGroupId: this.documentGroupId,
    };
  }

  static fromPrimitives(data: MedicalDocumentPrimitiveType): MedicalDocument {
    const legacyExtraction = data.extraction;
    const extractionsByCategory =
      data.extractionsByCategory &&
      Object.keys(data.extractionsByCategory).length > 0
        ? data.extractionsByCategory
        : legacyExtraction
          ? { [legacyExtraction.documentType]: legacyExtraction }
          : {};
    const legacyDetectedCategory =
      legacyExtraction?.documentType !== MedicalDocumentType.Other
        ? legacyExtraction?.documentType
        : undefined;
    const detectedCategories =
      data.detectedCategories?.length > 0
        ? data.detectedCategories
        : legacyDetectedCategory
          ? [
              {
                category: legacyDetectedCategory,
                confidence: legacyExtraction?.documentTypeConfidence,
                summary: legacyExtraction?.summary,
              },
            ]
          : [];
    const primaryDetectedCategory =
      data.primaryDetectedCategory ?? legacyDetectedCategory;
    const finalCategory =
      data.finalCategory ?? data.validatedExtraction?.documentType;

    return new MedicalDocument(
      data.id,
      data.ownerId,
      data.animalIds,
      data.originalFileName,
      data.mimeType,
      data.fileSize,
      data.storageKey,
      data.temporaryStorageKey,
      data.documentLocations || [],
      data.status,
      data.requestedCategory,
      primaryDetectedCategory,
      detectedCategories,
      data.classificationOutcome ??
        MedicalDocument.classificationOutcomeFor(
          data.requestedCategory,
          detectedCategories,
        ),
      extractionsByCategory,
      finalCategory,
      data.documentCode,
      data.documentSequence,
      data.documentCountryCode,
      data.validatedExtraction,
      data.assignments || [],
      data.providerMetadata,
      data.pdfRasterRescue,
      data.analysisInvocationArn,
      data.analysisOutputUri,
      data.failureReason,
      data.rejectionReason,
      data.rejectionComment,
      data.version,
      data.createdAt,
      data.updatedAt,
      data.reviewedAt,
      data.description,
      data.acceptedAt ??
        (data.status === MedicalDocumentStatus.Accepted
          ? data.reviewedAt
          : undefined),
      data.replacementOfDocumentId,
      data.documentGroupId ?? data.id,
      data.uploadedBy ? { ...data.uploadedBy } : undefined,
      data.vaccinationReminders,
    );
  }

  get extraction(): MedicalDocumentExtraction | undefined {
    if (this.primaryDetectedCategory) {
      return this.extractionsByCategory[this.primaryDetectedCategory];
    }
    return Object.values(this.extractionsByCategory)[0];
  }

  private ensureStatus(expected: MedicalDocumentStatus): void {
    if (this.status !== expected) {
      throw new ConflictError(`Document must be in status ${expected}`);
    }
  }

  private ensureVersion(expectedVersion: number): void {
    if (this.version !== expectedVersion) {
      throw new ConflictError('The document was modified by another request');
    }
  }

  private validateAssignments(
    assignments: MedicalDocumentAssignment[],
    extraction: MedicalDocumentExtraction,
    associatedAnimalIds: string[] = this.animalIds,
  ): void {
    const knownAnimalIds = new Set(associatedAnimalIds);
    const duplicatedAnimalIds = assignments
      .map((assignment) => assignment.animalId)
      .filter((animalId, index, values) => values.indexOf(animalId) !== index);

    if (duplicatedAnimalIds.length > 0) {
      throw new InvalidArgumentError(
        'Each animal can only have one document assignment',
      );
    }

    if (assignments.length !== knownAnimalIds.size) {
      throw new InvalidArgumentError(
        'Every animal associated with the document must have an assignment',
      );
    }

    const allItemIds = [
      ...extraction.diagnoses,
      ...extraction.medications,
      ...extraction.vaccinations,
      ...extraction.medicalOrders,
      ...(extraction.diagnosticResults || []),
      ...(extraction.diagnosticImages || []),
      ...(extraction.laboratoryResults || []),
    ].map((item) => item.id);
    const knownItemIds = new Set(allItemIds);

    if (knownItemIds.size !== allItemIds.length) {
      throw new InvalidArgumentError('Extracted item IDs must be unique');
    }

    for (const assignment of assignments) {
      if (!knownAnimalIds.has(assignment.animalId)) {
        throw new InvalidArgumentError(
          `Animal ${assignment.animalId} is not associated with this document`,
        );
      }
      if (
        assignment.extractedItemIds.some((itemId) => !knownItemIds.has(itemId))
      ) {
        throw new InvalidArgumentError(
          'An assignment contains an unknown extracted item',
        );
      }
    }
  }

  private validateDocumentLocations(
    documentLocations: MedicalDocumentLocation[],
  ): void {
    const knownAnimalIds = new Set(this.animalIds);
    const locationAnimalIds = documentLocations.map(
      (location) => location.animalId,
    );
    if (
      !documentLocations.length ||
      documentLocations.length !== knownAnimalIds.size ||
      new Set(locationAnimalIds).size !== locationAnimalIds.length ||
      locationAnimalIds.some((animalId) => !knownAnimalIds.has(animalId))
    ) {
      throw new InvalidArgumentError(
        'Every associated animal must have one final document location',
      );
    }
    const storageKeys = documentLocations.map((location) =>
      location.storageKey.trim(),
    );
    if (
      storageKeys.some((storageKey) => storageKey.length === 0) ||
      new Set(storageKeys).size !== storageKeys.length
    ) {
      throw new InvalidArgumentError(
        'Final document location keys must be non-empty and unique',
      );
    }
  }

  private validateDocumentCode(
    finalCategory: MedicalDocumentType,
    documentCode?: MedicalDocumentCode,
  ): void {
    const prefix = medicalDocumentCodePrefix(finalCategory);
    if (!prefix) {
      if (documentCode) {
        throw new InvalidArgumentError(
          `Documents in category ${finalCategory} cannot have a consecutive code`,
        );
      }
      return;
    }

    if (!documentCode) {
      throw new InvalidArgumentError(
        `Documents in category ${finalCategory} require a consecutive code`,
      );
    }
    if (
      !Number.isSafeInteger(documentCode.sequence) ||
      documentCode.sequence < 1 ||
      documentCode.countryCode !== '57'
    ) {
      throw new InvalidArgumentError('The document code is invalid');
    }

    const expectedValue = `${prefix}-${documentCode.countryCode}-${documentCode.sequence
      .toString()
      .padStart(2, '0')}`;
    if (documentCode.value !== expectedValue) {
      throw new InvalidArgumentError(
        `The document code must match ${finalCategory}`,
      );
    }
  }

  private validateAnalysis(
    primaryDetectedCategory: MedicalDocumentType | undefined,
    detectedCategories: MedicalDocumentDetectedCategory[],
    extractionsByCategory: MedicalDocumentExtractionsByCategory,
  ): void {
    const categories = detectedCategories.map((item) => item.category);
    if (new Set(categories).size !== categories.length) {
      throw new InvalidArgumentError('Detected categories must be unique');
    }
    if (categories.includes(MedicalDocumentType.Other)) {
      throw new InvalidArgumentError(
        'OTHER is a fallback extraction, not a detected medical category',
      );
    }
    if (
      primaryDetectedCategory !== undefined &&
      !categories.includes(primaryDetectedCategory)
    ) {
      throw new InvalidArgumentError(
        'The primary detected category must be present in detected categories',
      );
    }
    if (primaryDetectedCategory === undefined && categories.length > 0) {
      throw new InvalidArgumentError(
        'A primary detected category is required when categories are detected',
      );
    }

    for (const [category, extraction] of Object.entries(
      extractionsByCategory,
    )) {
      if (extraction?.documentType !== (category as MedicalDocumentType)) {
        throw new InvalidArgumentError(
          'Every extraction must match its category key',
        );
      }
      if (
        categories.length > 0 &&
        !categories.includes(category as MedicalDocumentType)
      ) {
        throw new InvalidArgumentError(
          'An extraction cannot be added for a category that was not detected',
        );
      }
    }

    if (
      categories.some(
        (category) => extractionsByCategory[category] === undefined,
      )
    ) {
      throw new InvalidArgumentError(
        'Every detected category must have its own extraction',
      );
    }
  }

  private resolveClassificationOutcome(
    detectedCategories: MedicalDocumentDetectedCategory[],
  ): MedicalDocumentClassificationOutcome {
    return MedicalDocument.classificationOutcomeFor(
      this.requestedCategory,
      detectedCategories,
    );
  }

  private static classificationOutcomeFor(
    requestedCategory: MedicalDocumentType | undefined,
    detectedCategories: MedicalDocumentDetectedCategory[],
  ): MedicalDocumentClassificationOutcome {
    const categories = new Set(
      detectedCategories.map((detection) => detection.category),
    );
    if (categories.size === 0) {
      return MedicalDocumentClassificationOutcome.Unclassified;
    }
    if (!requestedCategory) {
      return categories.size === 1
        ? MedicalDocumentClassificationOutcome.Detected
        : MedicalDocumentClassificationOutcome.Multiple;
    }
    if (!categories.has(requestedCategory)) {
      return MedicalDocumentClassificationOutcome.Mismatch;
    }
    return categories.size === 1
      ? MedicalDocumentClassificationOutcome.Match
      : MedicalDocumentClassificationOutcome.MatchWithAdditional;
  }

  private validateExtractionShape(extraction: MedicalDocumentExtraction): void {
    const has = {
      diagnoses: extraction.diagnoses.length > 0,
      medications: extraction.medications.length > 0,
      vaccinations: extraction.vaccinations.length > 0,
      medicalOrders: extraction.medicalOrders.length > 0,
      clinicalHistory: extraction.clinicalHistory !== undefined,
      diagnosticResults: (extraction.diagnosticResults?.length || 0) > 0,
      diagnosticImages: (extraction.diagnosticImages?.length || 0) > 0,
      laboratoryReport: extraction.laboratoryReport !== undefined,
      laboratoryResults: (extraction.laboratoryResults?.length || 0) > 0,
      referral: extraction.referral !== undefined,
    };
    const allowed: Record<MedicalDocumentType, Set<keyof typeof has>> = {
      [MedicalDocumentType.Prescription]: new Set(['diagnoses', 'medications']),
      [MedicalDocumentType.MedicalOrder]: new Set([
        'diagnoses',
        'medicalOrders',
      ]),
      [MedicalDocumentType.Referral]: new Set([
        'diagnoses',
        'medications',
        'diagnosticResults',
        'referral',
      ]),
      [MedicalDocumentType.VaccinationCard]: new Set(['vaccinations']),
      [MedicalDocumentType.ClinicalHistory]: new Set([
        'diagnoses',
        'clinicalHistory',
        'diagnosticResults',
      ]),
      [MedicalDocumentType.DiagnosticImage]: new Set(['diagnosticImages']),
      [MedicalDocumentType.LaboratoryResult]: new Set([
        'laboratoryReport',
        'laboratoryResults',
      ]),
      [MedicalDocumentType.Other]: new Set(),
    };
    const invalidSections = Object.entries(has)
      .filter(
        ([section, present]) =>
          present &&
          !allowed[extraction.documentType].has(section as keyof typeof has),
      )
      .map(([section]) => section);

    if (invalidSections.length > 0) {
      throw new InvalidArgumentError(
        `The ${extraction.documentType} extraction contains data from other categories: ${invalidSections.join(', ')}`,
      );
    }
  }

  private touch(): void {
    this.updatedAt = new Date().toISOString();
  }
}
