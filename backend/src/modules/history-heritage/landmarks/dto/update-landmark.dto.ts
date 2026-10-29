import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';
import {
  IMAGE_URL_MESSAGE,
  IMAGE_URL_PATTERN,
  LANDMARK_TYPE_MESSAGE,
  LANDMARK_TYPE_PATTERN,
  toLowerTrimmed,
} from '../../heritage-rules';

/**
 * Body of `PATCH /landmarks/:id`. Send only what changes.
 * Send `null` to clear any field except the Arabic name. A landmark cannot move to another village.
 */
export class UpdateLandmarkDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nameAr?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  nameEng?: string | null;

  @Transform(toLowerTrimmed)
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(LANDMARK_TYPE_PATTERN, { message: LANDMARK_TYPE_MESSAGE })
  type?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(10000)
  descriptionAr?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  @Matches(IMAGE_URL_PATTERN, { message: IMAGE_URL_MESSAGE })
  imageUrl?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
