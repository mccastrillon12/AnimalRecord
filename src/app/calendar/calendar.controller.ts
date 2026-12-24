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
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiHeader,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import type { Response } from 'express';
import { validate as isUuid } from 'uuid';
import { AnimalAccessPolicy } from '../../context/animal/application/animal-access-policy';
import {
  CALENDAR_REMINDER_DAYS,
  CALENDAR_TIME_ZONE,
  calendarFields,
  calendarRange,
  type CalendarEventInput,
} from '../../context/calendar/domain/calendar-event';
import {
  MongoCalendarEvents,
  type CalendarCursor,
} from '../../context/calendar/infrastructure/mongo-calendar-events';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class CalendarReminderDto {
  @ApiProperty() @IsBoolean() enabled: boolean;
  @ApiProperty({ type: [Number], example: [7, 1, 0] })
  @IsArray()
  @ArrayMaxSize(3)
  @IsIn(CALENDAR_REMINDER_DAYS, { each: true })
  daysBefore: (typeof CALENDAR_REMINDER_DAYS)[number][];
}

class CalendarEventDto implements CalendarEventInput {
  @ApiProperty({ maxLength: 200 }) @IsString() @MaxLength(200) name: string;
  @ApiPropertyOptional({ maxLength: 5000 })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(5000)
  notes?: string;
  @ApiPropertyOptional({ type: [String] })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsUUID(undefined, { each: true })
  animalIds?: string[];
  @ApiProperty() @IsBoolean() allDay: boolean;
  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  startsAt?: string;
  @ApiPropertyOptional({ format: 'date-time' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  endsAt?: string;
  @ApiPropertyOptional({ format: 'date' })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  startDate?: string;
  @ApiPropertyOptional({
    format: 'date',
    description: 'Exclusive end date for an all-day event',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  endDate?: string;
  @ApiPropertyOptional({ default: CALENDAR_TIME_ZONE })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(100)
  timeZone?: string;
  @ApiPropertyOptional({ type: CalendarReminderDto })
  @ValidateIf((_, value) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CalendarReminderDto)
  reminder?: CalendarReminderDto;
}

class UpdateCalendarEventDto extends CalendarEventDto {
  @ApiProperty({ minimum: 1 }) @IsInt() @Min(1) version: number;
}

class CalendarEventVersionDto {
  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  version: number;
}

class CalendarPageDto {
  @ApiProperty({ format: 'date' }) @IsString() from: string;
  @ApiProperty({ format: 'date', description: 'Exclusive upper bound' })
  @IsString()
  to: string;
  @ApiPropertyOptional({ default: CALENDAR_TIME_ZONE })
  @IsString()
  @MaxLength(100)
  timeZone = CALENDAR_TIME_ZONE;
  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 50;
  @ApiPropertyOptional()
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  @MaxLength(512)
  cursor?: string;
}

class CalendarAnimalDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
}

class CalendarEventResponseDto extends UpdateCalendarEventDto {
  @ApiPropertyOptional({
    description:
      'Medical origin. Linked events are edited in their source record.',
    type: 'object',
    properties: {
      type: { type: 'string', enum: ['VACCINATION', 'DEWORMING'] },
      animalId: { type: 'string', format: 'uuid' },
      documentId: { type: 'string', format: 'uuid' },
      vaccinationId: { type: 'string' },
      recordId: { type: 'string', format: 'uuid' },
    },
  })
  source?: import('../../context/calendar/domain/calendar-dose').CalendarDoseSource;
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ type: [CalendarAnimalDto] }) animals: CalendarAnimalDto[];
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiProperty({ format: 'date-time' }) updatedAt: string;
}

class CalendarPageResponseDto {
  @ApiProperty({ type: [CalendarEventResponseDto] })
  items: CalendarEventResponseDto[];
  @ApiPropertyOptional() nextCursor?: string;
}

@ApiTags('calendar')
@ApiBearerAuth('access-token')
@UseGuards(JwtAuthGuard)
@Controller('calendar/events')
export class CalendarController {
  constructor(
    private readonly events: MongoCalendarEvents,
    private readonly access: AnimalAccessPolicy,
  ) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CalendarPageResponseDto })
  async list(
    @Request() req: AuthenticatedRequest,
    @Query() query: CalendarPageDto,
  ) {
    const { from, to, timeZone, limit, cursor } = query;
    const range = calendarRange(from, to, timeZone);
    const owner = req.user.id;
    const encode = ({ startsAt, id }: CalendarCursor) =>
      Buffer.from(
        JSON.stringify([owner, from, to, timeZone, startsAt, id]),
      ).toString('base64url');
    let after: CalendarCursor | undefined;
    if (cursor !== undefined) {
      try {
        const data: unknown = JSON.parse(
          Buffer.from(cursor, 'base64url').toString(),
        );
        const startsAt: unknown = Array.isArray(data) ? data[4] : undefined;
        const id: unknown = Array.isArray(data) ? data[5] : undefined;
        if (
          typeof startsAt === 'string' &&
          new Date(startsAt).toISOString() === startsAt &&
          typeof id === 'string' &&
          isUuid(id) &&
          encode({ startsAt, id }) === cursor
        )
          after = { startsAt, id };
      } catch (error) {
        if (!(error instanceof SyntaxError || error instanceof RangeError))
          throw error;
      }
      if (!after) throw new InvalidArgumentError('Invalid calendar cursor');
    }
    const page = await this.events.list(owner, range, limit, after);
    return {
      items: page.items,
      ...(page.after && { nextCursor: encode(page.after) }),
    };
  }

  @Get(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CalendarEventResponseDto })
  detail(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.events.find(req.user.id, id.toLowerCase());
  }

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiCreatedResponse({ type: CalendarEventResponseDto })
  @ApiOkResponse({ type: CalendarEventResponseDto })
  async create(
    @Request() req: AuthenticatedRequest,
    @Headers('Idempotency-Key') key: string,
    @Body() input: CalendarEventDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!isUuid(key))
      throw new InvalidArgumentError('Idempotency-Key must be a UUID');
    const ids = [
      ...new Set((input.animalIds ?? []).map((id) => id.toLowerCase())),
    ];
    const owner = req.user.id;
    const result = await this.events.create(
      owner,
      key,
      calendarFields(input),
      ids,
      () => this.access.findWritableAnimals(ids, owner),
    );
    res.status(result.created ? 201 : 200);
    return result.event;
  }

  @Put(':id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: CalendarEventResponseDto })
  update(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() input: UpdateCalendarEventDto,
  ) {
    const ids = [
      ...new Set((input.animalIds ?? []).map((id) => id.toLowerCase())),
    ];
    const owner = req.user.id;
    return this.events.update(
      owner,
      id.toLowerCase(),
      input.version,
      calendarFields(input),
      ids,
      () => this.access.findWritableAnimals(ids, owner),
    );
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiNoContentResponse()
  remove(
    @Request() req: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CalendarEventVersionDto,
  ) {
    return this.events.remove(req.user.id, id.toLowerCase(), query.version);
  }
}
