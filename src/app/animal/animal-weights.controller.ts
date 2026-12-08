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
  StreamableFile,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsPositive,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Response } from 'express';
import { validate as isUuid } from 'uuid';
import { AnimalAccessPolicy } from '../../context/animal/application/animal-access-policy';
import { AnimalWriteCoordinator } from '../../context/animal-transfer/application/animal-write-coordinator';
import {
  WEIGHT_UNITS,
  WEIGHT_TRENDS,
  weightMeasurement,
  type WeightPreferences,
  type WeightUnit,
} from '../../context/animal-weight/domain/animal-weight-measurement';
import {
  MongoAnimalWeights,
  type WeightCursor,
} from '../../context/animal-weight/infrastructure/mongo-animal-weights';
import { weightHistoryXlsx } from '../../context/animal-weight/infrastructure/weight-history-xlsx';
import { isCivilDate } from '../../context/shared/domain/civil-date';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class WeightInputDto {
  @ApiProperty({ format: 'date' }) @IsString() date: string;
  @ApiProperty({ example: 7.5 }) @IsNumber() @IsPositive() weight: number;
  @ApiProperty({ enum: WEIGHT_UNITS }) @IsIn(WEIGHT_UNITS) unit: WeightUnit;
}

class WeightUpdateDto extends WeightInputDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version: number;
}

class DeleteWeightDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

class WeightPageDto {
  @ApiPropertyOptional({ format: 'date' })
  @IsOptional()
  @IsString()
  from?: string;
  @ApiPropertyOptional({ format: 'date', description: 'Exclusive upper bound' })
  @IsOptional()
  @IsString()
  to?: string;
  @ApiPropertyOptional({ default: 50, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;
}

function readCursor(token: string, scope: string): WeightCursor {
  try {
    const cursor = JSON.parse(
      Buffer.from(token, 'base64url').toString('utf8'),
    ) as Partial<WeightCursor> & { scope?: string };
    if (
      cursor?.scope !== scope ||
      !isCivilDate(cursor.date) ||
      typeof cursor.id !== 'string' ||
      !isUuid(cursor.id) ||
      typeof cursor.createdAt !== 'string' ||
      new Date(cursor.createdAt).toISOString() !== cursor.createdAt
    )
      throw new Error();
    return { date: cursor.date, createdAt: cursor.createdAt, id: cursor.id };
  } catch {
    throw new InvalidArgumentError('Invalid weight history cursor');
  }
}

function weightPage({ from, to, limit, cursor }: WeightPageDto, scope: string) {
  if (
    (from !== undefined && !isCivilDate(from)) ||
    (to !== undefined && !isCivilDate(to)) ||
    (from && to && from >= to)
  )
    throw new InvalidArgumentError('Use valid date limits in increasing order');
  return {
    from,
    to,
    limit,
    after: cursor === undefined ? undefined : readCursor(cursor, scope),
  };
}

function withNextCursor<Page extends { after?: WeightCursor }>(
  page: Page,
  scope: string,
) {
  const { after, ...body } = page;
  return {
    ...body,
    ...(after && {
      nextCursor: Buffer.from(JSON.stringify({ ...after, scope })).toString(
        'base64url',
      ),
    }),
  };
}

@ApiTags('animal-weight')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('animals/:animalId/weights')
export class AnimalWeightsController {
  constructor(
    private readonly weights: MongoAnimalWeights,
    private readonly access: AnimalAccessPolicy,
    private readonly writes: AnimalWriteCoordinator,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: WeightPageDto,
  ) {
    const scope = JSON.stringify([req.user.id, animalId, query.from, query.to]);
    const page = weightPage(query, scope);
    await this.access.findOwnedAnimal(animalId, req.user.id);
    const result = await this.weights.list(animalId, page);
    await this.access.findOwnedAnimal(animalId, req.user.id);
    return withNextCursor(result, scope);
  }

  @Get('export')
  @Header('Cache-Control', 'private, no-store')
  async export(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
  ) {
    await this.access.findOwnedAnimal(animalId, req.user.id);
    const file = await this.weights.exportHistory(animalId, weightHistoryXlsx);
    await this.access.findOwnedAnimal(animalId, req.user.id);
    return new StreamableFile(file, {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      disposition: `attachment; filename="historial-peso-${animalId}.xlsx"`,
    });
  }

  @Post()
  async create(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Headers('idempotency-key') key: string,
    @Body() input: WeightInputDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    if (typeof key !== 'string' || !isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const at = new Date();
    const fields = weightMeasurement(input.date, input.weight, input.unit, at);
    const { created, measurement } = await this.writes.run(
      [animalId],
      req.user.id,
      () => this.weights.create(animalId, req.user.id, key, fields, at),
      { kind: 'WEIGHT_CREATE' },
    );
    response.status(created ? 201 : 200);
    return measurement;
  }

  @Put(':weightId')
  update(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('weightId', ParseUUIDPipe) weightId: string,
    @Body() input: WeightUpdateDto,
  ) {
    const fields = weightMeasurement(
      input.date,
      input.weight,
      input.unit,
      new Date(),
    );
    return this.writes.run(
      [animalId],
      req.user.id,
      () =>
        this.weights.update(
          animalId,
          req.user.id,
          weightId,
          input.version,
          fields,
        ),
      { kind: 'WEIGHT_UPDATE' },
    );
  }

  @Delete(':weightId')
  @HttpCode(204)
  remove(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('weightId', ParseUUIDPipe) weightId: string,
    @Query() { version }: DeleteWeightDto,
  ) {
    return this.writes.run(
      [animalId],
      req.user.id,
      () =>
        this.weights.remove(
          animalId,
          req.user.id,
          weightId,
          version,
          new Date(),
        ),
      { kind: 'WEIGHT_DELETE' },
    );
  }
}

class WeightPreferencesDto implements WeightPreferences {
  @ApiProperty({ enum: WEIGHT_UNITS })
  @IsIn(WEIGHT_UNITS)
  unit: WeightPreferences['unit'];
  @ApiProperty({ enum: WEIGHT_TRENDS })
  @IsIn(WEIGHT_TRENDS)
  favorableTrend: WeightPreferences['favorableTrend'];
}

@ApiTags('animal-weight')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('users/me/weight-preferences')
export class WeightPreferencesController {
  constructor(private readonly weights: MongoAnimalWeights) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  preferences(@Request() req: AuthenticatedRequest) {
    return this.weights.preferences(req.user.id);
  }

  @Put()
  setPreferences(
    @Request() req: AuthenticatedRequest,
    @Body() preferences: WeightPreferencesDto,
  ) {
    return this.weights.setPreferences(req.user.id, preferences);
  }
}

@ApiTags('animal-weight')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('animal-ownership-history/:periodId/weights')
export class HistoricalAnimalWeightsController {
  constructor(private readonly weights: MongoAnimalWeights) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  async list(
    @Request() req: AuthenticatedRequest,
    @Param('periodId', ParseUUIDPipe) periodId: string,
    @Query() query: WeightPageDto,
  ) {
    const scope = JSON.stringify([
      'weight-history',
      req.user.id,
      periodId,
      query.from,
      query.to,
    ]);
    const result = await this.weights.historical(
      req.user.id,
      periodId,
      weightPage(query, scope),
    );
    return withNextCursor(result, scope);
  }
}
