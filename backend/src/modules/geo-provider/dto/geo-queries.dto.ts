import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength } from 'class-validator';

const toBoolean = ({ obj, key }: { obj: Record<string, unknown>; key: string }) => {
  const raw = obj[key];
  return typeof raw === 'string' ? raw.trim().toLowerCase() === 'true' : raw;
};

/** `GET /geo/places?q=لفتا&lang=ar&limit=5` */
export class SearchPlacesQueryDto {
  /** Village or place name, Arabic or English. */
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q!: string;

  @IsOptional()
  @IsIn(['ar', 'en'])
  lang?: 'ar' | 'en';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  limit?: number;

  /** ISO 3166-1 alpha-2 country code, e.g. PS. */
  @IsOptional()
  @Matches(/^[A-Za-z]{2}$/, { message: 'country must be a two-letter country code such as PS' })
  country?: string;

  /** `false` to search worldwide instead of only inside historic Palestine. */
  @IsOptional()
  @Transform(toBoolean)
  @IsBoolean()
  withinPalestine?: boolean;
}

/** `GET /geo/elevation?lat=31.7955&lng=35.1960` */
export class ElevationQueryDto {
  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-90)
  @Max(90)
  lat!: number;

  @Type(() => Number)
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(-180)
  @Max(180)
  lng!: number;
}
