import { IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { CULTURAL_CATEGORIES, type CulturalCategory } from '../../heritage-rules';

/** Body of `POST /villages/:villageId/cultural-practices`. */
export class CreateCulturalPracticeDto {
  @IsIn(CULTURAL_CATEGORIES)
  category!: CulturalCategory;

  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  nameEng?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
