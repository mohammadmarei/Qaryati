import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min } from 'class-validator';
import {
  IMAGE_URL_MESSAGE,
  IMAGE_URL_PATTERN,
  MAX_ELEVATION_METERS,
  MAX_LAND_AREA_DUNUMS,
  MIN_ELEVATION_METERS,
} from '../village-rules';

/**
 * Body of `POST /villages`. Only the current name is required: a village starts as a draft and may be
 * incomplete (ADR-0008, decision 9). The status is not accepted here; a new village is always `draft`.
 */
export class CreateVillageDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  currentName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  englishName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  nameOriginAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  nameOriginEng?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  arabicDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  engDescription?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  historicalOverviewAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  historicalOverviewEng?: string;

  /** Send `latitude` and `longitude` together. */
  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-90)
  @Max(90)
  latitude?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 6 })
  @Min(-180)
  @Max(180)
  longitude?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  governorateId?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  administrativeArea?: string;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(MIN_ELEVATION_METERS)
  @Max(MAX_ELEVATION_METERS)
  elevationMeters?: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 3 })
  @Min(0)
  @Max(MAX_LAND_AREA_DUNUMS)
  landAreaDunums?: number;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(IMAGE_URL_PATTERN, { message: IMAGE_URL_MESSAGE })
  image?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  altImage?: string;
}
