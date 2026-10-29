import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min, ValidateIf } from 'class-validator';
import { EVENT_DATE_MESSAGE, EVENT_DATE_PATTERN } from '../../heritage-rules';

/**
 * Body of `PATCH /historical-events/:id`. Send only what changes.
 * Send `null` to clear any field except the Arabic title. An event cannot move to another village.
 */
export class UpdateHistoricalEventDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  titleAr?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(500)
  titleEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(10000)
  descriptionAr?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @Matches(EVENT_DATE_PATTERN, { message: EVENT_DATE_MESSAGE })
  eventDate?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
