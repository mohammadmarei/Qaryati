import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { CULTURAL_CATEGORIES, type CulturalCategory } from '../../heritage-rules';

/**
 * Body of `PATCH /cultural-practices/:id`. Send only what changes; `null` clears any field except the
 * category and the Arabic name. A practice cannot move to another village.
 */
export class UpdateCulturalPracticeDto {
  @IsOptional()
  @IsIn(CULTURAL_CATEGORIES)
  category?: CulturalCategory;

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
  @MaxLength(10000)
  descriptionAr?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
