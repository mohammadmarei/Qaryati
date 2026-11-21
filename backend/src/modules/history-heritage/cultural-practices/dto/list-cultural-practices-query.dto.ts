import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { CULTURAL_CATEGORIES, type CulturalCategory } from '../../heritage-rules';

export const CULTURAL_PRACTICE_SORT_FIELDS = ['category', 'nameAr', 'createdAt'] as const;
export type CulturalPracticeSortField = (typeof CULTURAL_PRACTICE_SORT_FIELDS)[number];

/** `GET /villages/12/cultural-practices?category=food&q=مسخن` */
export class ListCulturalPracticesQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English names. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(CULTURAL_CATEGORIES)
  category?: CulturalCategory;
}
