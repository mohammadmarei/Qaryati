import { IsInt, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, Min } from 'class-validator';
import { EVENT_DATE_MESSAGE, EVENT_DATE_PATTERN } from '../../heritage-rules';

/**
 * Body of `POST /villages/:villageId/historical-events`.
 * The date is optional: many events are known only from a description. That the day exists and is not
 * in the future is checked in the service, because it depends on today's date.
 */
export class CreateHistoricalEventDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  titleAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  titleEng?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10000)
  descriptionEng?: string;

  @IsOptional()
  @IsString()
  @Matches(EVENT_DATE_PATTERN, { message: EVENT_DATE_MESSAGE })
  eventDate?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
