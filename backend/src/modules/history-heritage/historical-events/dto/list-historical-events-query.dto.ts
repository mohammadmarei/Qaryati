import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { MIN_EVENT_YEAR } from '../../heritage-rules';

export const HISTORICAL_EVENT_SORT_FIELDS = ['eventDate', 'titleAr', 'createdAt'] as const;
export type HistoricalEventSortField = (typeof HISTORICAL_EVENT_SORT_FIELDS)[number];

/**
 * `GET /villages/12/historical-events?fromYear=1900&toYear=1950&sort=-eventDate`
 * Without a sort the list is a timeline: oldest first, undated events last.
 * A year filter keeps only dated events.
 */
export class ListHistoricalEventsQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English titles. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_EVENT_YEAR)
  @Max(9999)
  fromYear?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_EVENT_YEAR)
  @Max(9999)
  toYear?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number;
}
