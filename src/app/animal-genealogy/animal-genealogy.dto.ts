import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional, OmitType } from '@nestjs/swagger';
import {
  type AddManualRelative,
  type EditManualRelative,
  MANUAL_RELATIONSHIPS,
  MANUAL_RELATIVE_SEXES,
  type ManualRelationship,
  type ManualRelativeSex,
} from '../../context/animal-genealogy/domain/manual-relative';

export class AnimalGenealogyPageDto {
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit = 20;

  @ApiPropertyOptional({ description: 'Cursor from the previous page' })
  @IsOptional()
  @IsUUID()
  cursor?: string;
}

export class ManualBirthEstimateDto {
  @ApiPropertyOptional({ type: Boolean })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  unknownBirthDate?: boolean;

  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  approximateAgeMinMonths?: number;

  @ApiPropertyOptional({ type: Number, minimum: 0 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsInt()
  @Min(0)
  approximateAgeMaxMonths?: number;
}

export class CreateManualRelativeDto
  extends ManualBirthEstimateDto
  implements AddManualRelative
{
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Omit to link to the registered animal at the root',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  anchorId?: string;

  @ApiPropertyOptional({
    format: 'uuid',
    description:
      'Other parent of a manual child in the selected pair. Only for CHILD.',
  })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsUUID()
  familyPartnerId?: string;

  @ApiProperty({ enum: MANUAL_RELATIONSHIPS, example: 'MOTHER' })
  @IsIn(MANUAL_RELATIONSHIPS)
  relationship: ManualRelationship;

  @ApiProperty({ example: 'Madera', maxLength: 100 })
  @IsString()
  @MaxLength(100)
  name: string;

  @ApiPropertyOptional({ enum: MANUAL_RELATIVE_SEXES })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsIn(MANUAL_RELATIVE_SEXES)
  sex?: ManualRelativeSex;

  @ApiPropertyOptional({ format: 'date', example: '2017-08-04' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  birthDate?: string;

  @ApiPropertyOptional({ default: true })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  isAlive?: boolean;

  @ApiPropertyOptional({ format: 'date', example: '2024-10-29' })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  deathDate?: string;
}

export class ManualRelativeResponseDto extends OmitType(
  CreateManualRelativeDto,
  ['anchorId', 'isAlive'] as const,
) {
  @ApiProperty({ format: 'uuid' }) id: string;
  @ApiProperty({ format: 'uuid' }) anchorId: string;
  @ApiProperty() isAlive: boolean;
  @ApiProperty({ format: 'date-time' }) createdAt: string;
  @ApiPropertyOptional({ format: 'uuid' }) photoRevision?: string;
}

export class AnimalGenealogyResponseDto {
  @ApiProperty({ format: 'uuid' }) animalId: string;
  @ApiProperty({ type: [ManualRelativeResponseDto] })
  items: ManualRelativeResponseDto[];
  @ApiPropertyOptional() nextCursor?: string;
}

export class ManualRelativeDetailDto extends ManualRelativeResponseDto {
  @ApiProperty({ format: 'uuid' }) treeAnimalId: string;
  @ApiProperty() readOnly: boolean;
  @ApiProperty({ type: String, nullable: true }) tutorName: string | null;
  @ApiPropertyOptional({ format: 'uri' }) photoUrl?: string;
  @ApiPropertyOptional({ description: 'Signed photo lifetime in seconds' })
  photoExpiresIn?: number;
}

export class EditManualRelativeDto
  extends ManualBirthEstimateDto
  implements EditManualRelative
{
  @ApiPropertyOptional({ maxLength: 100 })
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsString()
  @MaxLength(100)
  name?: string;

  @ApiPropertyOptional({ enum: MANUAL_RELATIVE_SEXES, nullable: true })
  @IsOptional()
  @IsIn(MANUAL_RELATIVE_SEXES)
  sex?: ManualRelativeSex | null;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  birthDate?: string | null;

  @ApiPropertyOptional()
  @ValidateIf((_, value: unknown) => value !== undefined)
  @IsBoolean()
  isAlive?: boolean;

  @ApiPropertyOptional({ type: String, format: 'date', nullable: true })
  @IsOptional()
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  deathDate?: string | null;
}

export class ManualRelativeDetailQuery {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  familyBranchId?: string;
}
