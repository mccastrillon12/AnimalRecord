import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiOkResponse,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import type { Response } from 'express';
import { GenealogyRequests } from '../../context/animal-genealogy/application/genealogy-requests';
import {
  GENEALOGY_DECISIONS,
  GENEALOGY_REQUEST_DIRECTIONS,
  type GenealogyAction,
  type GenealogyDirection,
} from '../../context/animal-genealogy/domain/genealogy-request';
import {
  REGISTERED_RELATIONSHIPS,
  type RegisteredRelationship,
} from '../../context/animal-genealogy/domain/registered-genealogy';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';

class CreateGenealogyRequestDto {
  @ApiProperty({ format: 'uuid' }) @IsUUID() animalId: string;
  @ApiProperty({ format: 'uuid' }) @IsUUID() relativeAnimalId: string;
  @ApiProperty({ enum: REGISTERED_RELATIONSHIPS })
  @IsIn(REGISTERED_RELATIONSHIPS)
  relationship: RegisteredRelationship;
}

class GenealogyDecisionDto {
  @ApiProperty({ enum: GENEALOGY_DECISIONS })
  @IsIn(GENEALOGY_DECISIONS)
  decision: Exclude<GenealogyAction, 'CANCEL'>;
}

class GenealogyInboxDto {
  @ApiPropertyOptional({
    enum: GENEALOGY_REQUEST_DIRECTIONS,
    default: 'INCOMING',
  })
  @IsIn(GENEALOGY_REQUEST_DIRECTIONS)
  direction: GenealogyDirection = 'INCOMING';

  @ApiPropertyOptional({ minimum: 1, maximum: 50, default: 20 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(512)
  cursor?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  familyBranchId?: string;

  @ApiPropertyOptional({ enum: ['PENDING'] })
  @IsOptional()
  @IsIn(['PENDING'])
  status?: 'PENDING';
}

@ApiTags('animal-genealogy')
@Controller('animal-genealogy/requests')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class GenealogyRequestsController {
  constructor(private readonly requests: GenealogyRequests) {}

  @Post()
  @Header('Cache-Control', 'private, no-store')
  @ApiHeader({
    name: 'Idempotency-Key',
    required: true,
    schema: { type: 'string', format: 'uuid' },
  })
  @ApiOperation({
    summary: 'Send a registered genealogy request to another owner',
  })
  async create(
    @Request() req: AuthenticatedRequest,
    @Headers('Idempotency-Key') key: string,
    @Body() input: CreateGenealogyRequestDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { request, created } = await this.requests.create(
      req.user.id,
      key,
      input,
    );
    response.status(created ? 201 : 200);
    return request;
  }

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List sent or received genealogy requests' })
  list(
    @Request() req: AuthenticatedRequest,
    @Query() query: GenealogyInboxDto,
  ) {
    return this.requests.list(
      req.user.id,
      query.direction,
      query.limit,
      query.cursor,
      { familyBranchId: query.familyBranchId, status: query.status },
    );
  }

  @Get(':requestId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Read a genealogy request as a participant' })
  @ApiOkResponse({
    description:
      'Authorized request detail with senderName and responderName (null if unavailable)',
  })
  detail(
    @Request() req: AuthenticatedRequest,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.requests.detail(req.user.id, requestId);
  }

  @Post(':requestId/decision')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Accept or reject a received genealogy request' })
  decision(
    @Request() req: AuthenticatedRequest,
    @Param('requestId', ParseUUIDPipe) requestId: string,
    @Body() input: GenealogyDecisionDto,
  ) {
    return this.requests.act(req.user.id, requestId, input.decision);
  }

  @Post(':requestId/cancel')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Cancel a sent genealogy request' })
  cancel(
    @Request() req: AuthenticatedRequest,
    @Param('requestId', ParseUUIDPipe) requestId: string,
  ) {
    return this.requests.act(req.user.id, requestId, 'CANCEL');
  }
}
