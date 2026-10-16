import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Max, Min } from 'class-validator';

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/**
 * Query parameters shared by every list endpoint:
 * `?page=2&limit=20&sort=name,-updatedAt`
 *
 * Extend it with resource-specific filters, e.g.
 * `class ListVillagesQueryDto extends PaginationQueryDto { governorateId?: number }`.
 */
export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  limit: number = DEFAULT_PAGE_SIZE;

  /** Comma-separated fields; a leading `-` means descending. */
  @IsOptional()
  @IsString()
  @Matches(/^-?[A-Za-z][A-Za-z0-9_]*(,-?[A-Za-z][A-Za-z0-9_]*)*$/, {
    message: 'sort must be a comma-separated list of field names, each optionally prefixed with "-"',
  })
  sort?: string;
}
