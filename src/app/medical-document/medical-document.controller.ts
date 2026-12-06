import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  ApiOperation,
  ApiParam,
  ApiQuery,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { AnalyzeMedicalDocumentDto } from './analyze-medical-document.dto';
import { FindMedicalDocumentsDto } from './find-medical-documents.dto';
import {
  MedicalDocumentReviewDecision,
  ReviewMedicalDocumentDto,
} from './review-medical-document.dto';
import {
  MedicalDocumentDownloadResponseDto,
  MedicalDocumentResponseDto,
  toMedicalDocumentResponse,
} from './medical-document-response.dto';
import { MedicalDocumentAnalysisRunner } from '../../context/medical-document/application/medical-document-analysis-runner';
import { MedicalDocumentReviewer } from '../../context/medical-document/application/medical-document-reviewer';
import { MedicalDocumentFinder } from '../../context/medical-document/application/medical-document-finder';
import { MedicalDocumentDownloader } from '../../context/medical-document/application/medical-document-downloader';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { HttpErrorDto } from '../shared/dto/http-error.dto';
import { MedicalDocumentAnalysisRefresher } from '../../context/medical-document/application/medical-document-analysis-refresher';
import {
  MEDICAL_DOCUMENT_REJECTION_REASON_OPTIONS,
  MedicalDocumentRejectionReasonOptionDto,
} from './medical-document-review-options.dto';
import {
  MedicalDocumentFeedbackRegisteredDto,
  MedicalDocumentFeedbackSummaryDto,
  RecordMedicalDocumentFeedbackDto,
} from './medical-document-feedback.dto';
import { MedicalDocumentFeedbackService } from '../../context/medical-document/application/medical-document-feedback-service';
import { MedicalDocumentFieldCatalog } from '../../context/medical-document/application/medical-document-field-catalog';
import { MedicalDocumentReplacementService } from '../../context/medical-document/application/medical-document-replacement-service';
import { MedicalDocumentAssociationRemover } from '../../context/medical-document/application/medical-document-association-remover';
import { AnimalWriteCoordinator } from '../../context/animal-transfer/application/animal-write-coordinator';
import { MedicalDocumentWriteCoordinator } from '../../context/medical-document/application/medical-document-write-coordinator';
import { MedicalDocumentStatus } from '../../context/medical-document/domain/medical-document';
import {
  AnalyzeMedicalDocumentReplacementDto,
  RemoveMedicalDocumentFromAnimalDto,
  ReviewMedicalDocumentReplacementDto,
} from './replace-medical-document.dto';
import {
  MedicalDocumentFieldCatalogQueryDto,
  MedicalDocumentFieldCatalogResponseDto,
} from './medical-document-field-catalog.dto';
import { ToggleVaccinationReminderDto } from './vaccination-reminder.dto';

type UploadedDocumentFile = {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
};

@ApiTags('medical-documents')
@ApiExtraModels(ReviewMedicalDocumentDto)
@ApiResponse({
  status: 500,
  type: HttpErrorDto,
  description:
    'Internal persistence failure. Coordinated mutations/polling do not start if journal preparation fails. Preserve document IDs/versions and refresh, rather than restarting analysis automatically.',
})
@Controller('medical-documents')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class MedicalDocumentController {
  constructor(
    private readonly analysisRunner: MedicalDocumentAnalysisRunner,
    private readonly analysisRefresher: MedicalDocumentAnalysisRefresher,
    private readonly reviewer: MedicalDocumentReviewer,
    private readonly finder: MedicalDocumentFinder,
    private readonly downloader: MedicalDocumentDownloader,
    private readonly feedbackService: MedicalDocumentFeedbackService,
    private readonly fieldCatalog: MedicalDocumentFieldCatalog,
    private readonly replacementService: MedicalDocumentReplacementService,
    private readonly writes: AnimalWriteCoordinator,
    private readonly documentWrites: MedicalDocumentWriteCoordinator,
  ) {}

  @Get('field-catalog')
  @Header('Cache-Control', 'private, max-age=3600')
  @ApiOperation({
    summary: 'Get localized presentation metadata for a medical extraction',
    description:
      'Returns Spanish labels and rendering metadata without changing the canonical English JSON keys or medical values.',
  })
  @ApiResponse({
    status: 200,
    description:
      'Versioned field catalog for the requested category and locale.',
    type: MedicalDocumentFieldCatalogResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: 'Unsupported category or locale.',
    type: HttpErrorDto,
  })
  fieldCatalogForCategory(
    @Query() query: MedicalDocumentFieldCatalogQueryDto,
  ): MedicalDocumentFieldCatalogResponseDto {
    return this.fieldCatalog.get(query.category, query.locale);
  }

  @Get('rejection-reasons')
  @ApiOperation({
    summary: 'List the reasons available when rejecting an AI extraction',
  })
  @ApiResponse({
    status: 200,
    description: 'Stable reason codes and labels for the rejection dropdown.',
    type: [MedicalDocumentRejectionReasonOptionDto],
  })
  rejectionReasons(): ReadonlyArray<MedicalDocumentRejectionReasonOptionDto> {
    return MEDICAL_DOCUMENT_REJECTION_REASON_OPTIONS;
  }

  @Post('ai-feedback')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Increment the global anonymous like or dislike counter',
    description:
      'The feedback is intentionally not associated with a user, document, animal, category, or blueprint. Every valid request increments one global counter.',
  })
  @ApiResponse({
    status: 200,
    description: 'The selected global counter was incremented.',
    type: MedicalDocumentFeedbackRegisteredDto,
  })
  async recordFeedback(
    @Body() dto: RecordMedicalDocumentFeedbackDto,
  ): Promise<MedicalDocumentFeedbackRegisteredDto> {
    await this.feedbackService.record(dto.value);
    return { registered: true };
  }

  @Get('ai-feedback/summary')
  @ApiOperation({ summary: 'Get the global anonymous AI process feedback' })
  @ApiResponse({
    status: 200,
    description: 'Global likes, dislikes, total responses, and approval rate.',
    type: MedicalDocumentFeedbackSummaryDto,
  })
  async feedbackSummary(): Promise<MedicalDocumentFeedbackSummaryDto> {
    return this.feedbackService.summary();
  }

  @Post('analyze')
  @ApiResponse({
    status: 409,
    description:
      'Medical writes are temporarily blocked while an animal transfer is processed.',
    type: HttpErrorDto,
  })
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Upload a veterinary document and start asynchronous analysis',
    description:
      'Validates animal ownership, stores the private source file in S3, starts Amazon Bedrock Data Automation, and returns immediately. Poll GET /medical-documents/{documentId} until the status changes from ANALYZING.',
  })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'animalIds'],
      properties: {
        file: {
          type: 'string',
          format: 'binary',
          description:
            'PDF, JPEG, PNG, or TIFF document. Maximum application size: 10 MB.',
        },
        animalIds: {
          type: 'array',
          minItems: 1,
          uniqueItems: true,
          items: { type: 'string', format: 'uuid' },
          description:
            'Animals that may receive information from the document. Every animal must belong to the authenticated user.',
        },
        requestedCategory: {
          type: 'string',
          enum: [
            'PRESCRIPTION',
            'MEDICAL_ORDER',
            'REFERRAL',
            'VACCINATION_CARD',
            'CLINICAL_HISTORY',
            'DIAGNOSTIC_IMAGE',
            'LABORATORY_RESULT',
            'OTHER',
          ],
          description:
            'Optional category selected before upload. Omit for a general upload.',
        },
        description: {
          type: 'string',
          maxLength: 500,
          description:
            'Optional user-authored note stored with the document. It is not sent to AI.',
        },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description: 'Analysis accepted. The returned status is ANALYZING.',
    type: MedicalDocumentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'Missing file, unsupported format, invalid signature, empty file, or invalid animal IDs.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid access token.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 403,
    description:
      'At least one animal does not belong to the authenticated user.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 404,
    description: 'At least one requested animal does not exist.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 413,
    description: 'The uploaded file exceeds the 10 MB application limit.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 502,
    description:
      'S3 or Amazon Bedrock Data Automation could not process the document.',
    type: HttpErrorDto,
  })
  async analyze(
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() dto: AnalyzeMedicalDocumentDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto> {
    if (!file) throw new InvalidArgumentError('A document file is required');

    const document = await this.writes.run(
      dto.animalIds,
      request.user.id,
      () =>
        this.analysisRunner.run(
          request.user.id,
          dto.animalIds,
          {
            originalFileName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            content: file.buffer,
          },
          dto.requestedCategory,
          dto.description,
        ),
      { kind: 'MEDICAL_ANALYZE' },
    );
    return toMedicalDocumentResponse(document);
  }

  @Post(':documentId/replacement-analysis')
  @HttpCode(HttpStatus.ACCEPTED)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024 } }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary: 'Analyze a candidate replacement for an accepted document',
    description:
      'Available during the first 48 hours after acceptance. The current accepted file and extraction remain unchanged until the replacement is explicitly accepted.',
  })
  @ApiParam({ name: 'documentId', format: 'uuid' })
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file', 'documentVersion', 'animalIds'],
      properties: {
        file: { type: 'string', format: 'binary' },
        documentVersion: { type: 'integer', minimum: 1 },
        animalIds: {
          type: 'array',
          minItems: 1,
          items: { type: 'string', format: 'uuid' },
          description:
            'Selected animals from this document group. Multipart clients may send a JSON array.',
        },
        description: { type: 'string', maxLength: 500 },
      },
    },
  })
  @ApiResponse({
    status: 202,
    description:
      'Replacement candidate created. Poll its returned id using GET /medical-documents/{candidateId}.',
    type: MedicalDocumentResponseDto,
  })
  @ApiResponse({
    status: 409,
    description:
      'The 48-hour window expired, the document changed, another replacement is active, or an animal is reserved for transfer.',
    type: HttpErrorDto,
  })
  @ApiResponse({ status: 400, type: HttpErrorDto })
  @ApiResponse({ status: 401, type: HttpErrorDto })
  @ApiResponse({ status: 403, type: HttpErrorDto })
  @ApiResponse({ status: 404, type: HttpErrorDto })
  @ApiResponse({ status: 413, type: HttpErrorDto })
  @ApiResponse({ status: 502, type: HttpErrorDto })
  async analyzeReplacement(
    @Param('documentId') documentId: string,
    @UploadedFile() file: UploadedDocumentFile | undefined,
    @Body() dto: AnalyzeMedicalDocumentReplacementDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto> {
    if (!file) throw new InvalidArgumentError('A document file is required');
    const candidate = await this.documentWrites.forGroup(
      documentId,
      request.user.id,
      dto.animalIds,
      () =>
        this.replacementService.start(
          documentId,
          request.user.id,
          dto.documentVersion,
          dto.animalIds,
          dto.description,
          {
            originalFileName: file.originalname,
            mimeType: file.mimetype,
            size: file.size,
            content: file.buffer,
          },
        ),
      'MEDICAL_REPLACEMENT_ANALYZE',
    );
    return toMedicalDocumentResponse(candidate);
  }

  @Put(':documentId/replacement-review')
  @ApiOperation({
    summary: 'Accept or reject an analyzed replacement candidate',
    description:
      'REJECT deletes only candidate artifacts. ACCEPT replaces file, description, extraction, and final category only for the selected animals. The selected category controls the S3 folder and business code; the original 48-hour deadline is preserved.',
  })
  @ApiParam({ name: 'documentId', format: 'uuid' })
  @ApiBody({ type: ReviewMedicalDocumentReplacementDto })
  @ApiResponse({
    status: 200,
    description:
      'Returns the selected independent animal documents, updated on ACCEPT and unchanged on REJECT.',
    type: [MedicalDocumentResponseDto],
  })
  @ApiResponse({ status: 400, type: HttpErrorDto })
  @ApiResponse({ status: 401, type: HttpErrorDto })
  @ApiResponse({ status: 403, type: HttpErrorDto })
  @ApiResponse({ status: 404, type: HttpErrorDto })
  @ApiResponse({ status: 409, type: HttpErrorDto })
  @ApiResponse({ status: 502, type: HttpErrorDto })
  async reviewReplacement(
    @Param('documentId') documentId: string,
    @Body() dto: ReviewMedicalDocumentReplacementDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto[]> {
    const documents = await this.documentWrites.forDocuments(
      [dto.candidateDocumentId],
      request.user.id,
      async () =>
        dto.decision === MedicalDocumentReviewDecision.Accept
          ? await this.replacementService.accept(
              documentId,
              dto.candidateDocumentId,
              request.user.id,
              dto.documentVersion,
              dto.candidateVersion,
              dto.documentVersions!,
              dto.finalCategory!,
              dto.validatedExtraction!,
              dto.assignments!,
            )
          : await this.replacementService.reject(
              documentId,
              dto.candidateDocumentId,
              request.user.id,
              dto.documentVersion,
              dto.candidateVersion,
            ),
      dto.decision === MedicalDocumentReviewDecision.Accept
        ? 'MEDICAL_REPLACEMENT_ACCEPT'
        : 'MEDICAL_REPLACEMENT_REJECT',
    );
    return documents.map(toMedicalDocumentResponse);
  }

  @Get(':documentId/related-documents')
  @ApiOperation({
    summary: 'List independent animal documents from the same upload',
    description:
      'Call this before replacement to render every related animal and retain the document id and version that belong to each selection.',
  })
  @ApiParam({ name: 'documentId', format: 'uuid' })
  @ApiResponse({ status: 200, type: [MedicalDocumentResponseDto] })
  @ApiResponse({ status: 401, type: HttpErrorDto })
  @ApiResponse({ status: 403, type: HttpErrorDto })
  @ApiResponse({ status: 404, type: HttpErrorDto })
  @ApiResponse({ status: 409, type: HttpErrorDto })
  async relatedDocuments(
    @Param('documentId') documentId: string,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto[]> {
    const documents = await this.documentWrites.forGroup(
      documentId,
      request.user.id,
      [],
      () =>
        this.replacementService.relatedDocuments(documentId, request.user.id),
      'MEDICAL_NORMALIZE_GROUP',
    );
    return documents.map(toMedicalDocumentResponse);
  }

  @Get(':documentId')
  @ApiResponse({
    status: 409,
    description:
      'Refreshing ANALYZING documents is temporarily blocked while an animal transfer is processed.',
    type: HttpErrorDto,
  })
  @ApiOperation({
    summary: 'Get a medical document and its extraction',
    description:
      'Returns only documents owned by the authenticated user. While status is ANALYZING, it also refreshes the asynchronous AWS job. Storage keys and AWS provider metadata are never exposed.',
  })
  @ApiParam({
    name: 'documentId',
    format: 'uuid',
    description: 'Medical document identifier',
  })
  @ApiResponse({
    status: 200,
    description: 'Medical document found.',
    type: MedicalDocumentResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid access token.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 403,
    description: 'The document belongs to another user.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Medical document not found.',
    type: HttpErrorDto,
  })
  async findOne(
    @Param('documentId') documentId: string,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto> {
    const document = await this.finder.findById(documentId, request.user.id);
    const refreshed =
      document.status === MedicalDocumentStatus.Analyzing
        ? await this.documentWrites.forDocuments(
            [documentId],
            request.user.id,
            async () =>
              this.analysisRefresher.refresh(
                await this.finder.findById(documentId, request.user.id),
              ),
            'MEDICAL_POLL',
          )
        : document;
    return toMedicalDocumentResponse(refreshed);
  }

  @Put(':documentId/review')
  @ApiOperation({
    summary: 'Accept or reject an analyzed medical document',
    description:
      'Acceptance requires the complete user-validated extraction and one assignment for every associated animal. Rejection only requires the current document version.',
  })
  @ApiParam({
    name: 'documentId',
    format: 'uuid',
    description:
      'Medical document identifier returned by the analysis endpoint',
  })
  @ApiBody({
    schema: { $ref: getSchemaPath(ReviewMedicalDocumentDto) },
    examples: {
      accept: {
        summary: 'Accept a corrected prescription',
        value: {
          decision: 'ACCEPT',
          documentVersion: 1,
          finalCategory: 'PRESCRIPTION',
          validatedExtraction: {
            documentType: 'PRESCRIPTION',
            documentTypeConfidence: 0.97,
            reportedRecommendations: 'Administrar con alimento',
            reportedObservations: 'Paciente tolera la vía oral',
            documentDate: '2026-07-19',
            issuer: {
              name: 'Dra. Ana Perez',
              clinic: 'Clinica Veterinaria Central',
              professionalId: 'MV-12345',
            },
            patientHints: ['Max'],
            diagnoses: [
              { id: 'diagnosis-1', name: 'Dermatitis', confidence: 0.94 },
            ],
            medications: [
              {
                id: 'medication-1',
                name: 'Amoxicilina',
                dose: '250 mg',
                route: 'Oral',
                frequency: 'Cada 12 horas',
                duration: '7 dias',
                confidence: 0.91,
              },
            ],
            vaccinations: [],
            medicalOrders: [],
            additionalFields: {},
            warnings: [],
          },
          assignments: [
            {
              animalId: '123e4567-e89b-42d3-a456-426614174000',
              extractedItemIds: ['diagnosis-1', 'medication-1'],
            },
          ],
        },
      },
      reject: {
        summary: 'Reject an extraction',
        value: {
          decision: 'REJECT',
          documentVersion: 1,
          rejectionReason: 'INCORRECT_INFORMATION',
        },
      },
    },
  })
  @ApiResponse({
    status: 200,
    description: 'Review applied. The status is ACCEPTED or REJECTED.',
    type: MedicalDocumentResponseDto,
  })
  @ApiResponse({
    status: 400,
    description:
      'Invalid extraction, missing assignment, duplicate item IDs, or an unknown assigned item.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid access token.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 403,
    description: 'The document or an animal belongs to another user.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Medical document or associated animal not found.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 409,
    description:
      'Version conflict, invalid document state, concurrent review, or an animal is reserved for transfer (ACCEPT and REJECT).',
    type: HttpErrorDto,
  })
  async review(
    @Param('documentId') documentId: string,
    @Body() dto: ReviewMedicalDocumentDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto> {
    const document = await this.documentWrites.forDocuments(
      [documentId],
      request.user.id,
      async () =>
        dto.decision === MedicalDocumentReviewDecision.Accept
          ? await this.reviewer.accept(
              documentId,
              request.user.id,
              dto.documentVersion,
              dto.finalCategory!,
              dto.validatedExtraction!,
              dto.assignments!,
              dto.vaccinationReminders,
            )
          : await this.reviewer.reject(
              documentId,
              request.user.id,
              dto.documentVersion,
              dto.rejectionReason!,
              dto.rejectionComment,
            ),
      dto.decision === MedicalDocumentReviewDecision.Accept
        ? 'MEDICAL_REVIEW_ACCEPT'
        : 'MEDICAL_REVIEW_REJECT',
    );

    return toMedicalDocumentResponse(document);
  }

  @Patch(':documentId/vaccination-reminders/:vaccinationId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Enable or disable a configured vaccination reminder',
  })
  @ApiResponse({ status: 200, type: MedicalDocumentResponseDto })
  @ApiResponse({ status: 404, type: HttpErrorDto })
  @ApiResponse({ status: 409, type: HttpErrorDto })
  async toggleVaccinationReminder(
    @Param('documentId') documentId: string,
    @Param('vaccinationId') vaccinationId: string,
    @Body() dto: ToggleVaccinationReminderDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto> {
    const document = await this.documentWrites.forDocuments(
      [documentId],
      request.user.id,
      () =>
        this.reviewer.setVaccinationReminderEnabled(
          documentId,
          request.user.id,
          dto.documentVersion,
          vaccinationId,
          dto.enabled,
        ),
      'MEDICAL_VACCINATION_REMINDER_TOGGLE',
    );
    return toMedicalDocumentResponse(document);
  }

  @Get(':documentId/download-url')
  @ApiOperation({
    summary: 'Get a temporary download URL for an accepted document',
    description:
      'Generates a private S3 URL valid for five minutes. Only accepted documents can be downloaded.',
  })
  @ApiParam({
    name: 'documentId',
    format: 'uuid',
    description: 'Medical document identifier',
  })
  @ApiResponse({
    status: 200,
    description: 'Temporary private download URL generated.',
    type: MedicalDocumentDownloadResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid access token.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 403,
    description: 'The document belongs to another user.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Medical document not found.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 409,
    description: 'The document has not been accepted.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 502,
    description: 'S3 could not generate the download URL.',
    type: HttpErrorDto,
  })
  async getDownloadUrl(
    @Param('documentId') documentId: string,
    @Request() request: { user: { id: string } },
  ): Promise<{ downloadUrl: string; expiresIn: number }> {
    return this.downloader.run(documentId, request.user.id);
  }
}

@ApiTags('medical-documents')
@Controller('animals/:animalId/medical-documents')
@ApiResponse({
  status: 500,
  type: HttpErrorDto,
  description:
    'Internal persistence failure. Coordinated writes do not start if journal preparation fails; preserve document IDs/versions and refresh before retrying.',
})
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class AnimalMedicalDocumentController {
  constructor(
    private readonly finder: MedicalDocumentFinder,
    private readonly associationRemover: MedicalDocumentAssociationRemover,
    private readonly documentWrites: MedicalDocumentWriteCoordinator,
  ) {}

  @Get()
  @ApiOperation({
    summary: 'List accepted medical documents associated with an animal',
    description:
      'Returns structured accepted documents ordered from newest to oldest after validating animal ownership. Use category to build category-specific views without downloading the original file. validatedExtraction is the user-approved source of truth.',
  })
  @ApiParam({
    name: 'animalId',
    format: 'uuid',
    description: 'Animal identifier',
  })
  @ApiResponse({
    status: 200,
    description: 'Accepted documents associated with the animal.',
    type: [MedicalDocumentResponseDto],
  })
  @ApiResponse({
    status: 400,
    description: 'The category query parameter is not supported.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 401,
    description: 'Missing or invalid access token.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 403,
    description: 'The animal belongs to another user.',
    type: HttpErrorDto,
  })
  @ApiResponse({
    status: 404,
    description: 'Animal not found.',
    type: HttpErrorDto,
  })
  async findByAnimal(
    @Param('animalId') animalId: string,
    @Query() query: FindMedicalDocumentsDto,
    @Request() request: { user: { id: string } },
  ): Promise<MedicalDocumentResponseDto[]> {
    const documents = await this.finder.findByAnimal(
      animalId,
      request.user.id,
      query.category,
    );
    return documents.map(toMedicalDocumentResponse);
  }

  @Delete(':documentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Remove a medical document only from this animal',
    description:
      "Deletes this animal's independent accepted MongoDB record and S3 object without affecting documents in the same documentGroupId that belong to other animals. Legacy multi-animal records remove only the requested association.",
  })
  @ApiParam({ name: 'animalId', format: 'uuid' })
  @ApiParam({ name: 'documentId', format: 'uuid' })
  @ApiQuery({ name: 'documentVersion', type: Number, minimum: 1 })
  @ApiResponse({ status: 204, description: 'Animal document removed.' })
  @ApiResponse({ status: 400, type: HttpErrorDto })
  @ApiResponse({ status: 401, type: HttpErrorDto })
  @ApiResponse({ status: 403, type: HttpErrorDto })
  @ApiResponse({ status: 404, type: HttpErrorDto })
  @ApiResponse({
    status: 409,
    description:
      'Version conflict, active replacement analysis, or transfer reservation prevents deletion. A legacy shared record requires all its animals to be writable.',
    type: HttpErrorDto,
  })
  @ApiResponse({ status: 502, type: HttpErrorDto })
  async removeFromAnimal(
    @Param('animalId') animalId: string,
    @Param('documentId') documentId: string,
    @Query() query: RemoveMedicalDocumentFromAnimalDto,
    @Request() request: { user: { id: string } },
  ): Promise<void> {
    await this.documentWrites.forDocuments(
      [documentId],
      request.user.id,
      () =>
        this.associationRemover.run(
          documentId,
          animalId,
          request.user.id,
          query.documentVersion,
        ),
      'MEDICAL_DELETE',
    );
  }
}
