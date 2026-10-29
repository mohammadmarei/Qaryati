import { Transform, Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { LANDMARK_TYPE_MESSAGE, LANDMARK_TYPE_PATTERN, toLowerTrimmed } from '../../heritage-rules';

export const LANDMARK_SORT_FIELDS = ['nameAr', 'type', 'createdAt'] as const;
export type LandmarkSortField = (typeof LANDMARK_SORT_FIELDS)[number];

/** `GET /villages/12/landmarks?type=religious_site&q=دير&sort=nameAr` */
export class ListLandmarksQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English names. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @Transform(toLowerTrimmed)
  @IsOptional()
  @IsString()
  @Matches(LANDMARK_TYPE_PATTERN, { message: LANDMARK_TYPE_MESSAGE })
  type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number;
}
