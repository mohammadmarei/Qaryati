import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { NAME_TYPES, type NameType } from '../village-name-rules';

/** Body of `POST /villages/:villageId/names`. */
export class CreateVillageNameDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  arName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  engName?: string;

  @IsIn(NAME_TYPES)
  nameType!: NameType;

  /** Makes this the village's preferred (displayed) name; the previous preferred name stops being one. */
  @IsOptional()
  @IsBoolean()
  isPreferred?: boolean;

  /** Documented meaning or origin of the name. */
  @IsOptional()
  @IsString()
  @MaxLength(5000)
  meaning?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  sourceId?: number;
}
