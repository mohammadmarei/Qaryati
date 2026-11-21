import { IsBoolean, IsIn, IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { NAME_TYPES, type NameType } from '../village-name-rules';

/**
 * Body of `PATCH /village-names/:id`. Send only what changes; `null` clears `engName`, `meaning` or
 * `sourceId`. A name cannot move to another village.
 */
export class UpdateVillageNameDto {
  @IsOptional()
  @IsString()
  @IsNotEmpty()
  @MaxLength(255)
  arName?: string;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(255)
  engName?: string | null;

  @IsOptional()
  @IsIn(NAME_TYPES)
  nameType?: NameType;

  @IsOptional()
  @IsBoolean()
  isPreferred?: boolean;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsString()
  @MaxLength(5000)
  meaning?: string | null;

  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsInt()
  @Min(1)
  sourceId?: number | null;
}
