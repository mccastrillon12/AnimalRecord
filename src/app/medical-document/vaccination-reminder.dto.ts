import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsString,
  IsUUID,
  Max,
  Min,
} from 'class-validator';
import type {
  VaccinationReminderSelection,
  VaccinationReminderSettings,
} from '../../context/medical-document/domain/vaccination-reminder-settings';

export class VaccinationReminderSelectionDto implements VaccinationReminderSelection {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  animalId: string;

  @ApiProperty({
    description:
      'ID of an assigned vaccine in validatedExtraction.vaccinations',
  })
  @IsString()
  @IsNotEmpty()
  vaccinationId: string;

  @ApiProperty({ type: [Number], minItems: 1, example: [7, 1, 0] })
  @IsArray()
  @ArrayMinSize(1)
  @IsInt({ each: true })
  @Min(0, { each: true })
  @Max(Number.MAX_SAFE_INTEGER, { each: true })
  daysBefore: number[];

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}

export class VaccinationReminderSettingsDto
  extends VaccinationReminderSelectionDto
  implements VaccinationReminderSettings
{
  @ApiProperty({ format: 'date', example: '2027-03-10' })
  nextDoseDate: string;
}

export class ToggleVaccinationReminderDto {
  @ApiProperty({ minimum: 1 })
  @IsInt()
  @Min(1)
  documentVersion: number;

  @ApiProperty()
  @IsBoolean()
  enabled: boolean;
}
