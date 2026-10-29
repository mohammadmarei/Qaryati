import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { FACILITY_TYPE_MESSAGE, FACILITY_TYPE_PATTERN } from '../../economy-rules';

export const FACILITY_SORT_FIELDS = ['nameAr', 'type', 'createdAt'] as const;
export type FacilitySortField = (typeof FACILITY_SORT_FIELDS)[number];

/** `GET /villages/12/facilities?type=school&q=مدارس&sort=nameAr` */
export class ListFacilitiesQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English names. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsString()
  @Matches(FACILITY_TYPE_PATTERN, { message: FACILITY_TYPE_MESSAGE })
  type?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number;
}
