import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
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
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  PickType,
  getSchemaPath,
} from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import type { Response } from 'express';
import { RegisteredGenealogy } from '../../context/animal-genealogy/application/registered-genealogy';
import {
  REGISTERED_RELATIONSHIPS,
  type RegisteredRelationship,
} from '../../context/animal-genealogy/domain/registered-genealogy';
import {
  MANUAL_RELATIVE_SEXES,
  type ManualRelativeSex,
} from '../../context/animal-genealogy/domain/manual-relative';
import { InvalidArgumentError } from '../../context/shared/domain/errors/InvalidArgumentError';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import { AnimalGenealogyPageDto } from './animal-genealogy.dto';

class AnimalCodeQuery {
  @ApiPropertyOptional({
    example: 'AR-F012',
    description: 'Exact code. Use either code or q.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  code?: string;

  @ApiPropertyOptional({
    example: 'AR-F',
    description:
      'Code prefix with a species letter and optional digits. Use either q or code.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  q?: string;
}

class RegisteredAnimalPreviewDto {
  @ApiProperty({ format: 'uuid' })
  id: string;

  @ApiProperty({ example: 'AR-F012' })
  code: string;

  @ApiProperty()
  name: string;

  @ApiProperty()
  sameOwner: boolean;

  @ApiProperty({
    type: String,
    enum: ['DOG', 'CAT', 'BOVINE', 'EQUINE'],
    nullable: true,
  })
  species: string | null;

  @ApiProperty({ type: String, enum: MANUAL_RELATIVE_SEXES, nullable: true })
  sex: ManualRelativeSex | null;

  @ApiPropertyOptional({ type: String, format: 'date', example: '2022-08-10' })
  birthDate?: string;

  @ApiPropertyOptional({ type: Boolean, example: true })
  unknownBirthDate?: true;

  @ApiPropertyOptional({ type: Number, minimum: 0, example: 0 })
  approximateAgeMinMonths?: number;

  @ApiPropertyOptional({ type: Number, minimum: 0, example: 6 })
  approximateAgeMaxMonths?: number;

  @ApiProperty() isAlive: boolean;
  @ApiProperty({ type: String, format: 'date', nullable: true })
  deathDate: string | null;

  @ApiPropertyOptional()
  ownerName?: string;

  @ApiPropertyOptional({ example: 'l***@e***' })
  ownerEmail?: string;

  @ApiPropertyOptional({
    format: 'uri',
    description: 'Temporary signed profile image URL.',
  })
  profilePictureUrl?: string;
}

class RegisteredAnimalSearchDto {
  @ApiProperty({ type: [RegisteredAnimalPreviewDto] })
  items: RegisteredAnimalPreviewDto[];
}

class RegisteredLinkBody {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  relativeAnimalId: string;

  @ApiProperty({ enum: REGISTERED_RELATIONSHIPS })
  @IsIn(REGISTERED_RELATIONSHIPS)
  relationship: RegisteredRelationship;

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Other parent in the confirmed pair. Only for CHILD.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  familyPartnerId?: string;
}

class RemoveRegisteredLinkQuery extends PickType(RegisteredLinkBody, [
  'relationship',
] as const) {}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class RegisteredGenealogyController {
  constructor(private readonly genealogy: RegisteredGenealogy) {}

  @Get('registered-animals')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Find registered relatives by exact AnimalRecord code or prefix',
  })
  @ApiExtraModels(RegisteredAnimalPreviewDto, RegisteredAnimalSearchDto)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(RegisteredAnimalPreviewDto) },
        { $ref: getSchemaPath(RegisteredAnimalSearchDto) },
      ],
    },
  })
  lookup(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: AnimalCodeQuery,
  ) {
    if (query.code !== undefined && query.q === undefined)
      return this.genealogy.lookup(req.user.id, animalId, query.code);
    if (query.q !== undefined && query.code === undefined)
      return this.genealogy.search(req.user.id, animalId, query.q);
    throw new InvalidArgumentError('Specify exactly one of code or q');
  }

  @Get('registered-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'List confirmed registered relatives of an animal' })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Query() query: AnimalGenealogyPageDto,
  ) {
    return this.genealogy.list(
      req.user.id,
      animalId,
      query.limit,
      query.cursor,
    );
  }

  @Post('registered-links')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary:
      'Confirm a genealogy link or add a child to a pair of the same owner',
  })
  async add(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Body() body: RegisteredLinkBody,
    @Res({ passthrough: true }) response: Response,
  ) {
    const result = await this.genealogy.add(
      req.user.id,
      animalId,
      body.relativeAnimalId,
      body.relationship,
      body.familyPartnerId,
    );
    response.status(result.created ? 201 : 200);
    return result.link;
  }

  @Delete('registered-links/:relativeAnimalId')
  @HttpCode(204)
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({ summary: 'Remove a relationship involving an owned animal' })
  @ApiNoContentResponse({ description: 'The selected relationship is absent' })
  remove(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeAnimalId', ParseUUIDPipe) relativeAnimalId: string,
    @Query() query: RemoveRegisteredLinkQuery,
  ) {
    return this.genealogy.remove(
      req.user.id,
      animalId,
      relativeAnimalId,
      query.relationship,
    );
  }
}
