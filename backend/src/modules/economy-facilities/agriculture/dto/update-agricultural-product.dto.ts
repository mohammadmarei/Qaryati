import {
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  ValidateIf,
} from 'class-validator';

/**
 * Body of `PATCH /agricultural-products/:id`. Send only what changes.
 * Send `null` to clear `nameEng`, `descriptionAr` or `descriptionEng`; the Arabic name cannot be cleared.
 */
export class UpdateAgriculturalProductDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nameAr?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(80)
  nameEng?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  descriptionAr?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(2000)
  descriptionEng?: string | null;
}
