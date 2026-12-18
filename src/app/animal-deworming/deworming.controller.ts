import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Request,
  Res,
  UploadedFile,
  UseGuards,
  UseInterceptors,
  ValidationPipe,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiExtraModels,
  ApiHeader,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { Response } from 'express';
import { validate as isUuid } from 'uuid';
import { AnimalAccessPolicy } from '../../context/animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../context/animal-transfer/application/animal-write-coordinator';
import {
  WEIGHT_UNITS,
  weightInPounds,
  type WeightUnit,
} from '../../context/animal-weight/domain/animal-weight-measurement';
import {
  DEWORMING_LABEL_LIMIT,
  DEWORMING_REMINDER_DAYS,
  dewormingFields,
  readDewormingLabel,
  type DewormingFields,
  type DewormingInput,
} from '../../context/animal-deworming/deworming-record';
import { MongoDeworming } from '../../context/animal-deworming/mongo-deworming';
import { CatalogsFinder } from '../../context/catalogs/application/catalogs-finder';
import {
  DEWORMING_TYPES,
  type DewormingType,
} from '../../context/catalogs/domain/deworming-product-type';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class DewormingDto implements DewormingInput {
  @ApiProperty({ format: 'date' }) @IsString() appliedOn: string;
  @ApiProperty({ enum: DEWORMING_TYPES })
  @IsIn(DEWORMING_TYPES)
  type: DewormingType;
  @ApiPropertyOptional({ type: String, format: 'uuid', nullable: true })
  @IsOptional()
  @IsUUID()
  productTypeId?: string | null;
  @ApiProperty() @IsString() @MaxLength(160) brand: string;
  @ApiProperty() @IsString() @MaxLength(160) dose: string;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  manufacturer?: string | null;
  @ApiPropertyOptional({ type: String, nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  notes?: string | null;
  @ApiPropertyOptional({ type: Number, nullable: true, minimum: 0 })
  @IsOptional()
  @IsNumber()
  @IsPositive()
  weight?: number | null;
  @ApiPropertyOptional({ enum: WEIGHT_UNITS, nullable: true })
  @IsOptional()
  @IsIn(WEIGHT_UNITS)
  weightUnit?: WeightUnit | null;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @IsString()
  nextDoseDate?: string | null;
  @ApiPropertyOptional({ isArray: true, enum: DEWORMING_REMINDER_DAYS })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(DEWORMING_REMINDER_DAYS, { each: true })
  reminderDays?: number[];
}

class ReplaceDewormingDto extends DewormingDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version: number;
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsBoolean()
  removeLabel?: boolean;
}

class PageDto {
  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}
class RemoveDewormingDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

const labelUpload = FileInterceptor('label', {
  limits: {
    files: 1,
    fields: 1,
    fileSize: DEWORMING_LABEL_LIMIT + 1,
    fieldSize: 32_768,
  },
});
const formSchema = {
  type: 'object',
  required: ['data'],
  properties: {
    data: { type: 'string', description: 'JSON-encoded record fields' },
    label: { type: 'string', format: 'binary' },
  },
};
const validateBody = new ValidationPipe({
  whitelist: true,
  forbidNonWhitelisted: true,
  transform: true,
});

async function parseBody<T>(
  body: unknown,
  contentType: string | undefined,
  metatype: TypeOf<T>,
): Promise<T> {
  let payload = body;
  if (contentType?.toLowerCase().startsWith('multipart/form-data')) {
    const data = (body as { data?: unknown } | undefined)?.data;
    if (typeof data !== 'string')
      throw new InvalidArgumentError(
        'The multipart data field must contain the record JSON',
      );
    try {
      payload = JSON.parse(data) as unknown;
    } catch {
      throw new InvalidArgumentError(
        'The multipart data field must contain valid JSON',
      );
    }
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload))
    throw new InvalidArgumentError('A deworming record object is required');
  return (await validateBody.transform(payload, {
    type: 'body',
    metatype,
  })) as T;
}

type TypeOf<T> = new () => T;
type UploadedLabel = { buffer: Buffer; mimetype: string };

@ApiTags('animal-deworming')
@ApiExtraModels(DewormingDto, ReplaceDewormingDto)
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('animals/:animalId/deworming')
export class DewormingController {
  constructor(
    private readonly records: MongoDeworming,
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
    private readonly catalogs: CatalogsFinder,
  ) {}

  private async recordFields(
    input: DewormingDto,
    now: Date,
  ): Promise<DewormingFields> {
    const fields = dewormingFields(input, now);
    if (input.productTypeId == null) return fields;
    const option = await this.catalogs.findDewormingProductType(
      input.productTypeId.toLowerCase(),
      input.type,
    );
    if (!option)
      throw new InvalidArgumentError(
        'The product type is invalid for this deworming type',
      );
    return { ...fields, productType: { id: option.id, name: option.name } };
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() page: PageDto,
  ) {
    const ownerId = req.user.id;
    await this.access.findOwnedAnimal(animalId, ownerId);
    return this.records.list({ animalId, ownerId }, page.limit, page.cursor);
  }

  @Get('current')
  @Header('Cache-Control', 'private, no-store')
  async current(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
  ) {
    const ownerId = req.user.id;
    const animal = await this.access.findOwnedAnimal(animalId, ownerId);
    const weightKg = animal.toPrimitives().weight ?? null;
    const current = await this.records.current(animalId, ownerId);
    await this.access.findOwnedAnimal(animalId, ownerId);
    return {
      ...current,
      currentWeightKg: weightKg,
      currentWeightLb: weightKg === null ? null : weightInPounds(weightKg),
    };
  }

  @Get(':recordId')
  @Header('Cache-Control', 'private, no-store')
  async detail(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
  ) {
    const ownerId = req.user.id;
    await this.access.findOwnedAnimal(animalId, ownerId);
    return this.records.detail({ animalId, ownerId }, id);
  }

  @Get(':recordId/label/download-url')
  @Header('Cache-Control', 'private, no-store')
  async download(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
  ) {
    const ownerId = req.user.id;
    await this.access.findOwnedAnimal(animalId, ownerId);
    const download = await this.records.download({ animalId, ownerId }, id);
    await this.access.findOwnedAnimal(animalId, ownerId);
    return download;
  }

  @Post()
  @UseInterceptors(labelUpload)
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({
    schema: { oneOf: [{ $ref: getSchemaPath(DewormingDto) }, formSchema] },
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('idempotency-key') key: string,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) response: Response,
    @UploadedFile() label?: UploadedLabel,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const input = await parseBody(body, contentType, DewormingDto);
    const file = readDewormingLabel(label);
    const now = new Date();
    const fields = await this.recordFields(input, now);
    const result = await this.writes.run(
      [animalId],
      req.user.id,
      () =>
        this.records.create(
          animalId,
          req.user.id,
          key,
          fields,
          now.toISOString(),
          file,
        ),
      { kind: 'DEWORMING_CREATE' },
    );
    response.status(result.created ? 201 : 200);
    return result.record;
  }

  @Put(':recordId')
  @UseInterceptors(labelUpload)
  @ApiConsumes('application/json', 'multipart/form-data')
  @ApiBody({
    schema: {
      oneOf: [{ $ref: getSchemaPath(ReplaceDewormingDto) }, formSchema],
    },
  })
  async update(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
    @Headers('content-type') contentType: string | undefined,
    @Body() body: unknown,
    @UploadedFile() label?: UploadedLabel,
  ) {
    const input = await parseBody(body, contentType, ReplaceDewormingDto);
    if (label && input.removeLabel)
      throw new InvalidArgumentError(
        'Choose whether to replace or remove the label',
      );
    const now = new Date();
    const fields = await this.recordFields(input, now);
    const file = readDewormingLabel(label);
    return this.writes.run(
      [animalId],
      req.user.id,
      () =>
        this.records.update(
          animalId,
          req.user.id,
          id,
          input.version,
          fields,
          new Date().toISOString(),
          input.removeLabel ?? false,
          file,
        ),
      { kind: 'DEWORMING_UPDATE' },
    );
  }

  @Delete(':recordId')
  @HttpCode(204)
  remove(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
    @Query() query: RemoveDewormingDto,
  ) {
    return this.writes.run(
      [animalId],
      req.user.id,
      () =>
        this.records.remove(
          animalId,
          req.user.id,
          id,
          query.version,
          new Date().toISOString(),
        ),
      { kind: 'DEWORMING_DELETE' },
    );
  }
}

@ApiTags('animal-deworming')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('animal-ownership-history/:periodId/deworming')
export class HistoricalDewormingController {
  constructor(private readonly records: MongoDeworming) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Query() page: PageDto,
  ) {
    const { animalId, ownerId } = await this.records.historicalScope(
      periodId,
      req.user.id,
    );
    return {
      animalId,
      periodId,
      readOnly: true,
      ...(await this.records.list(
        { animalId, ownerId, periodId },
        page.limit,
        page.cursor,
      )),
    };
  }

  @Get(':recordId')
  @Header('Cache-Control', 'private, no-store')
  async detail(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
  ) {
    const { animalId, ownerId } = await this.records.historicalScope(
      periodId,
      req.user.id,
    );
    return this.records.detail({ animalId, ownerId, periodId }, id);
  }

  @Get(':recordId/label/download-url')
  @Header('Cache-Control', 'private, no-store')
  async download(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Param('recordId', ParseUUIDPipe) id: string,
  ) {
    const { animalId, ownerId, archiveId } = await this.records.historicalScope(
      periodId,
      req.user.id,
    );
    return this.records.download(
      { animalId, ownerId, periodId },
      id,
      archiveId,
    );
  }
}
