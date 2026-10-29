import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';

export const ECONOMIC_ACTIVITY_SORT_FIELDS = ['nameAr', 'createdAt'] as const;
export type EconomicActivitySortField =
  (typeof ECONOMIC_ACTIVITY_SORT_FIELDS)[number];

/** `GET /villages/12/economic-activities?q=زيتون&sourceId=3&sort=-createdAt` */
export class ListEconomicActivitiesQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English names. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number;
}
