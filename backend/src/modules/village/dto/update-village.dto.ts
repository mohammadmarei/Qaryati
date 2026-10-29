import { IsIn, IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, ValidateIf } from 'class-validator';
import {
  IMAGE_URL_MESSAGE,
  IMAGE_URL_PATTERN,
  MAX_ELEVATION_METERS,
  MAX_LAND_AREA_DUNUMS,
  MIN_ELEVATION_METERS,
  RECORD_STATUSES,
  type RecordStatus,
} from '../village-rules';

const present = (_: unknown, v: unknown) => v !== null && v !== undefined;

/**
 * Body of `PATCH /villages/:id`. Send only what changes; `null` clears an optional field
 * (the current name cannot be cleared). `recordStatus: "published"` is refused with 422 and the list of
 * missing fields when the village has no name, governorate or coordinates (ADR-0008, decision 9).
 */
export class UpdateVillageDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  currentName?: string;

  @ValidateIf(present)
  @IsString()
  @MaxLength(255)
  englishName?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(10000)
  nameOriginAr?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(10000)
  nameOriginEng?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(10000)
  arabicDescription?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(10000)
  engDescription?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(20000)
  historicalOverviewAr?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(20000)
  historicalOverviewEng?: string | null;

  /** Latitude and longitude are set or cleared together. */
  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude?: number | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude?: number | null;

  @ValidateIf(present)
  @IsInt()
  @Min(1)
  governorateId?: number | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(255)
  administrativeArea?: string | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_ELEVATION_METERS)
  @Max(MAX_ELEVATION_METERS)
  elevationMeters?: number | null;

  @ValidateIf(present)
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_LAND_AREA_DUNUMS)
  landAreaDunums?: number | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(255)
  @Matches(IMAGE_URL_PATTERN, { message: IMAGE_URL_MESSAGE })
  image?: string | null;

  @ValidateIf(present)
  @IsString()
  @MaxLength(255)
  altImage?: string | null;

  @IsOptional()
  @IsIn(RECORD_STATUSES)
  recordStatus?: RecordStatus;
}
