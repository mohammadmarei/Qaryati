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
  FACILITY_TYPE_MESSAGE,
  FACILITY_TYPE_PATTERN,
  MAX_FACILITY_COUNT,
  MIN_FACILITY_COUNT,
} from '../../economy-rules';

/**
 * Body of `POST /villages/:villageId/facilities`.
 * A count is a number, so it needs a source (ADR-0008, decision 8); that is checked in the service.
 */
export class CreateFacilityDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  nameEng?: string;

  /** Kind of facility, e.g. `school`, `clinic`, `mosque`. Written the same way everywhere (lowercase, hyphens). */
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(FACILITY_TYPE_PATTERN, { message: FACILITY_TYPE_MESSAGE })
  type?: string;

  /** How many of them the village has. Leave it out when unknown; do not send 0. */
  @IsOptional()
  @IsInt()
  @Min(MIN_FACILITY_COUNT)
  @Max(MAX_FACILITY_COUNT)
  count?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
