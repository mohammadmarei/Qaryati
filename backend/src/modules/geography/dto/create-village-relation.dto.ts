import { IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { MAX_DISTANCE_KM } from '../geography-rules';

/**
 * Body of `POST /villages/:villageId/relations`: "this village is near `relatedVillageId`".
 * A distance needs a source (checked in the service, ADR-0008 decision 8); a description may be saved without one.
 */
export class CreateVillageRelationDto {
  @IsInt()
  @Min(1)
  relatedVillageId!: number;

  @IsOptional()
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(MAX_DISTANCE_KM)
  distanceKm?: number;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
