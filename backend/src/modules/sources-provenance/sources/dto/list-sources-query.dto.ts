import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';
import { SOURCE_TYPES, type SourceType } from './create-source.dto';

export const SOURCE_SORT_FIELDS = ['title', 'publicationDate', 'createdAt'] as const;
export type SourceSortField = (typeof SOURCE_SORT_FIELDS)[number];

/** `GET /sources?q=census&type=census&page=1&limit=20&sort=-publicationDate` */
export class ListSourcesQueryDto extends PaginationQueryDto {
  /** Searches title, author, organization and reference. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(SOURCE_TYPES)
  type?: SourceType;
}
