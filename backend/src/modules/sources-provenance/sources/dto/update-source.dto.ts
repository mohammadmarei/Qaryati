import { IsDateString, IsIn, IsISO8601, IsNotEmpty, IsOptional, IsString, IsUrl, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { SOURCE_TYPES, type SourceType } from './create-source.dto';

/**
 * Body of `PATCH /sources/:id`. Every field is optional; send only what changes.
 * Send `null` to clear an optional field (for example `"url": null`).
 */
export class UpdateSourceDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(500)
  title?: string;

  @IsOptional()
  @IsIn(SOURCE_TYPES)
  type?: SourceType;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  author?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  organization?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUrl({ require_protocol: true, protocols: ['http', 'https'] })
  @MaxLength(1000)
  url?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  reference?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsDateString({ strict: true })
  publicationDate?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsISO8601({ strict: true })
  accessedAt?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  notesAr?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  notesEn?: string | null;
}
