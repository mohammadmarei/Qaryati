import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

/**
 * Body of `PATCH /economic-activities/:id`. Send only what changes.
 * Send `null` to clear `nameEng` or `sourceId`. The Arabic name cannot be cleared,
 * and an activity cannot move to another village.
 */
export class UpdateEconomicActivityDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  nameAr?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  nameEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
