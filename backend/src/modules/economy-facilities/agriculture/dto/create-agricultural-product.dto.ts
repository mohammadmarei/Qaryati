import { IsNotEmpty, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * Body of `POST /agricultural-products`: one entry of the crop catalogue.
 * Lengths follow the columns (`name_eng` is 80 characters, `name_ar` 150).
 */
export class CreateAgriculturalProductDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  nameAr!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  nameEng?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionAr?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  descriptionEng?: string;
}
