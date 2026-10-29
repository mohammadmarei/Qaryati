import { IsOptional, IsString, MaxLength } from 'class-validator';
import { PaginationQueryDto } from '../../../../common';

export const AGRICULTURAL_PRODUCT_SORT_FIELDS = ['nameAr', 'nameEng', 'id'] as const;
export type AgriculturalProductSortField =
  (typeof AGRICULTURAL_PRODUCT_SORT_FIELDS)[number];

/** `GET /agricultural-products?q=زيت&sort=nameAr`, also used for `GET /villages/12/agricultural-products`. */
export class ListAgriculturalProductsQueryDto extends PaginationQueryDto {
  /** Searches the Arabic and English names. */
  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
