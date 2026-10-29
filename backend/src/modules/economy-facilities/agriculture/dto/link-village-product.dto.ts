import { IsInt, IsOptional, Min, ValidateIf } from 'class-validator';

/**
 * Body of `POST /villages/:villageId/agricultural-products`: the village grows this product.
 * The source is optional (descriptive fact), but must exist if given.
 */
export class LinkVillageProductDto {
  @IsInt()
  @Min(1)
  productId!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}

/** Body of `PATCH /villages/:villageId/agricultural-products/:productId`. Send `null` to clear the source. */
export class UpdateVillageProductDto {
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
