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
  FACILITY_TYPE_MESSAGE,
  FACILITY_TYPE_PATTERN,
  MAX_FACILITY_COUNT,
  MIN_FACILITY_COUNT,
} from '../../economy-rules';

/**
 * Body of `PATCH /facilities/:id`. Send only what changes.
 * Send `null` to clear `nameEng`, `type`, `count` or `sourceId`. The Arabic name cannot be cleared,
 * and a facility cannot move to another village.
 */
export class UpdateFacilityDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nameAr?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  nameEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(FACILITY_TYPE_PATTERN, { message: FACILITY_TYPE_MESSAGE })
  type?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(MIN_FACILITY_COUNT)
  @Max(MAX_FACILITY_COUNT)
  count?: number | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
