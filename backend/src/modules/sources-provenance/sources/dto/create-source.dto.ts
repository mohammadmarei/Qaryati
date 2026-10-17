import { IsDateString, IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength, MinLength } from 'class-validator';

export const SOURCE_TYPES = ['book', 'article', 'archive', 'census', 'website', 'oral-history', 'map'] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/**
 * Body of `POST /sources`. Field names are camelCase in the API and mapped
 * to the snake_case columns by the service. At least one of `author` or
 * `organization` is required (checked in the service, because it spans two fields).
 */
export class CreateSourceDto {
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  title!: string;

  @IsIn(SOURCE_TYPES)
  type!: SourceType;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  author?: string;

  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  organization?: string;

  @IsOptional()
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(1000)
  url?: string;

  /** Publisher, archive, volume and page: enough to find the source again. */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  reference?: string;

  /** Calendar date, e.g. `1945-01-01`. */
  @IsOptional()
  @IsDateString({ strict: true })
  publicationDate?: string;

  /** When an online source was consulted (ISO 8601 date-time). */
  @IsOptional()
  @IsISO8601({ strict: true })
  accessedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notesAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notesEn?: string;
}
