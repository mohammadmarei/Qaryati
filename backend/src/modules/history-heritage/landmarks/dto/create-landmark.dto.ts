import { Transform } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import {
  IMAGE_URL_MESSAGE,
  IMAGE_URL_PATTERN,
  LANDMARK_TYPE_MESSAGE,
  LANDMARK_TYPE_PATTERN,
  toLowerTrimmed,
} from '../../heritage-rules';

/** Body of `POST /villages/:villageId/landmarks`. */
export class CreateLandmarkDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  nameEng?: string;

  /** Kind of landmark, e.g. `religious_site`, `archaeological_site`. Written the same way everywhere. */
  @Transform(toLowerTrimmed)
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  @Matches(LANDMARK_TYPE_PATTERN, { message: LANDMARK_TYPE_MESSAGE })
  type?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string;

  /** One image: an http(s) URL or a path on this server. The column holds up to 255 characters. */
  @IsOptional()
  @IsString()
  @MaxLength(255)
  @Matches(IMAGE_URL_PATTERN, { message: IMAGE_URL_MESSAGE })
  imageUrl?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
