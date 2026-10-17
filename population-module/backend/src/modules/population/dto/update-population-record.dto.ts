import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  MAX_POPULATION,
  MIN_POPULATION,
  MIN_REFERENCE_YEAR,
} from '../population-rules';
import {
  FIGURE_TYPE_MESSAGE,
  FIGURE_TYPE_PATTERN,
} from './create-population-record.dto';

/**
 * Body of `PATCH /population-records/:id`. Send only what changes.
 * `sourceId` cannot be cleared, and a record cannot move to another village.
 * Send `null` to clear `typeOfFigure` or `notes`.
 */
export class UpdatePopulationRecordDto {
  @IsOptional()
  @IsInt()
  @Min(MIN_REFERENCE_YEAR)
  referenceYear?: number;

  @IsOptional()
  @IsInt()
  @Min(MIN_POPULATION)
  @Max(MAX_POPULATION)
  population?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(FIGURE_TYPE_PATTERN, { message: FIGURE_TYPE_MESSAGE })
  typeOfFigure?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}
