import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  MAX_POPULATION,
  MIN_POPULATION,
  MIN_REFERENCE_YEAR,
} from '../population-rules';

/** `census`, `estimate`, `official-registry`: lowercase words joined by hyphens. */
export const FIGURE_TYPE_PATTERN = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;
export const FIGURE_TYPE_MESSAGE =
  'typeOfFigure must be lowercase words joined by hyphens, e.g. "census" or "official-registry"';

/**
 * Body of `POST /villages/:villageId/population-records`.
 * The source is required: a population figure without a reference is not accepted.
 * The year must also not lie in the future (checked in the service, because it depends on today's date).
 */
export class CreatePopulationRecordDto {
  @IsInt()
  @Min(MIN_REFERENCE_YEAR)
  referenceYear!: number;

  @IsInt()
  @Min(MIN_POPULATION)
  @Max(MAX_POPULATION)
  population!: number;

  @IsInt()
  @Min(1)
  sourceId!: number;

  /** What kind of figure this is, e.g. `census` or `estimate`. Figures of different kinds never conflict. */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(FIGURE_TYPE_PATTERN, { message: FIGURE_TYPE_MESSAGE })
  typeOfFigure?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;
}
