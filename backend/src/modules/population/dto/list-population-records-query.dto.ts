import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Matches, Min } from 'class-validator';
import { PaginationQueryDto } from '../../../common';
import { MIN_REFERENCE_YEAR } from '../population-rules';
import {
  FIGURE_TYPE_MESSAGE,
  FIGURE_TYPE_PATTERN,
} from './create-population-record.dto';

export const POPULATION_SORT_FIELDS = [
  'referenceYear',
  'population',
  'createdAt',
] as const;
export type PopulationSortField = (typeof POPULATION_SORT_FIELDS)[number];

/** `GET /villages/12/population-records?yearFrom=1922&yearTo=1948&typeOfFigure=census&sort=-referenceYear` */
export class ListPopulationRecordsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_REFERENCE_YEAR)
  yearFrom?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_REFERENCE_YEAR)
  yearTo?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  sourceId?: number;

  @IsOptional()
  @IsString()
  @Matches(FIGURE_TYPE_PATTERN, { message: FIGURE_TYPE_MESSAGE })
  typeOfFigure?: string;
}
