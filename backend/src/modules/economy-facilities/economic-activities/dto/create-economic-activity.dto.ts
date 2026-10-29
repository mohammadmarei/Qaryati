import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

/**
 * Body of `POST /villages/:villageId/economic-activities`.
 * The Arabic name is required; the source is optional for descriptive text (ADR-0008, decision 8),
 * but a record without one stays in the review queue until a reviewer accepts it.
 */
export class CreateEconomicActivityDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  nameEng?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
