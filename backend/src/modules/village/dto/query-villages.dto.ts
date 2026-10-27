
import { IsOptional, IsString, IsIn, Matches, MaxLength } from 'class-validator';

export class QueryVillagesDto {
  @IsOptional()
  @IsString()
  @MaxLength(255)
  search?: string;

  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'governorateId must be a positive integer',
  })
  governorateId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  administrativeArea?: string;

  @IsOptional()
  @IsIn([
    'id',
    'current_name',
    'english_name',
    'administrative_area',
    'created_at',
  ])
  sortBy?: string;

  @IsOptional()
  @IsIn(['ASC', 'DESC', 'asc', 'desc'])
  order?: string;

  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'page must be a positive integer',
  })
  page?: string;

  @IsOptional()
  @Matches(/^[1-9]\d*$/, {
    message: 'limit must be a positive integer',
  })
  limit?: string;
}
