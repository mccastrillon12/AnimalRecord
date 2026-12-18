import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiExtraModels,
  ApiOkResponse,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
  OmitType,
  PickType,
  getSchemaPath,
} from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import {
  CONNECTED_GENEALOGY_SECTIONS,
  ConnectedGenealogy,
} from '../../context/animal-genealogy/application/connected-genealogy';
import {
  MANUAL_RELATIVE_SEXES,
  type ManualRelativeSex,
} from '../../context/animal-genealogy/domain/manual-relative';
import {
  REGISTERED_RELATIONSHIPS,
  type ConnectedGenealogyAnimal,
  type GenealogyAnimalSummary,
  type RegisteredRelationship,
} from '../../context/animal-genealogy/domain/registered-genealogy';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { AuthenticatedRequest } from '../shared/authenticated-request';
import { FamilyBranchDto } from './animal-family-branches.controller';
import {
  AnimalGenealogyPageDto,
  ManualRelativeDetailDto,
  ManualRelativeResponseDto,
} from './animal-genealogy.dto';

class ConnectedGenealogyQuery extends AnimalGenealogyPageDto {
  @ApiPropertyOptional({
    enum: CONNECTED_GENEALOGY_SECTIONS,
    default: 'registered-links',
  })
  @IsIn(CONNECTED_GENEALOGY_SECTIONS)
  section: (typeof CONNECTED_GENEALOGY_SECTIONS)[number] = 'registered-links';

  @ApiPropertyOptional({
    description:
      'Up to three comma-separated intermediate animal UUIDs in order.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(110)
  via?: string;
}

class ConnectedManualDetailQuery extends PickType(ConnectedGenealogyQuery, [
  'via',
] as const) {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  familyBranchId: string;
}

class GenealogyAnimalSummaryDto implements GenealogyAnimalSummary {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty() name: string;
  @ApiProperty() code: string;
  @ApiPropertyOptional({
    type: String,
    enum: MANUAL_RELATIVE_SEXES,
    nullable: true,
  })
  sex?: ManualRelativeSex | null;
  @ApiPropertyOptional() ownerName?: string;
  @ApiPropertyOptional({ example: '2022-08-10' }) birthDate?: string;
  @ApiPropertyOptional() isAlive?: boolean;
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  deathDate?: string | null;
}

class ConnectedAnimalDto
  extends OmitType(GenealogyAnimalSummaryDto, ['birthDate'] as const)
  implements ConnectedGenealogyAnimal
{
  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  birthDate?: string | null;
  @ApiPropertyOptional({ type: Boolean, example: true })
  unknownBirthDate?: true;
  @ApiPropertyOptional({ type: Number, minimum: 0 })
  approximateAgeMinMonths?: number;
  @ApiPropertyOptional({ type: Number, minimum: 0 })
  approximateAgeMaxMonths?: number;
}

class ConnectedRegisteredLinkDto {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) relativeAnimalId: string;
  @ApiProperty({ enum: REGISTERED_RELATIONSHIPS })
  relationship: RegisteredRelationship;
  @ApiPropertyOptional({ format: 'date-time' }) createdAt?: string;
  @ApiPropertyOptional({ type: GenealogyAnimalSummaryDto })
  animal?: GenealogyAnimalSummaryDto;
}

class ConnectedManualRelativeDto extends PickType(ManualRelativeResponseDto, [
  'id',
  'anchorId',
  'familyPartnerId',
  'name',
  'relationship',
  'sex',
  'birthDate',
  'unknownBirthDate',
  'approximateAgeMinMonths',
  'approximateAgeMaxMonths',
] as const) {}

class ConnectedFamilyBranchDto extends OmitType(FamilyBranchDto, [
  'pendingPartner',
] as const) {}

@ApiTags('animal-genealogy')
@Controller('animals/:animalId/genealogy/connected/:relativeAnimalId')
@UseGuards(JwtAuthGuard)
@ApiBearerAuth('access-token')
export class ConnectedGenealogyController {
  constructor(private readonly genealogy: ConnectedGenealogy) {}

  @Get()
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Read genealogy reached by a confirmed path from an owned animal',
  })
  @ApiExtraModels(
    ConnectedAnimalDto,
    ConnectedRegisteredLinkDto,
    ConnectedFamilyBranchDto,
    ConnectedManualRelativeDto,
  )
  @ApiOkResponse({
    schema: {
      type: 'object',
      required: ['rootAnimalId', 'animal', 'readOnly', 'section', 'items'],
      properties: {
        rootAnimalId: { type: 'string', format: 'uuid' },
        animal: { $ref: getSchemaPath(ConnectedAnimalDto) },
        readOnly: { type: 'boolean', enum: [true] },
        section: { type: 'string', enum: [...CONNECTED_GENEALOGY_SECTIONS] },
        items: {
          type: 'array',
          items: {
            oneOf: [
              { $ref: getSchemaPath(ConnectedRegisteredLinkDto) },
              { $ref: getSchemaPath(ConnectedFamilyBranchDto) },
              { $ref: getSchemaPath(ConnectedManualRelativeDto) },
            ],
          },
        },
        nextCursor: { type: 'string', format: 'uuid' },
      },
    },
  })
  list(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeAnimalId', ParseUUIDPipe) relativeAnimalId: string,
    @Query() query: ConnectedGenealogyQuery,
  ) {
    return this.genealogy.list(req.user.id, animalId, relativeAnimalId, query);
  }

  @Get('manual-relatives/:manualRelativeId')
  @Header('Cache-Control', 'private, no-store')
  @ApiOperation({
    summary: 'Read a manual relative in a confirmed connected family branch',
  })
  @ApiOkResponse({ type: ManualRelativeDetailDto })
  manualDetail(
    @Request() req: AuthenticatedRequest,
    @Param('animalId', ParseUUIDPipe) animalId: string,
    @Param('relativeAnimalId', ParseUUIDPipe) relativeAnimalId: string,
    @Param('manualRelativeId', ParseUUIDPipe) manualRelativeId: string,
    @Query() query: ConnectedManualDetailQuery,
  ) {
    return this.genealogy.manualDetail(
      req.user.id,
      animalId,
      relativeAnimalId,
      manualRelativeId,
      query.familyBranchId,
      query.via,
    );
  }
}
