import { Transform } from 'class-transformer';
import { IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common';
import { ROLES, type Role } from '../../sources-provenance';

export const USER_SORT_FIELDS = ['email', 'fullName', 'createdAt'] as const;

/** `GET /users?q=ahmad&role=editor&enabled=true&sort=-createdAt` */
export class ListUsersQueryDto extends PaginationQueryDto {
  /** Searches email and full name. */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  q?: string;

  @IsOptional()
  @IsIn(ROLES)
  role?: Role;

  // Query strings are text: only "true"/"false" are accepted, anything else fails validation.
  @IsOptional()
  @Transform(({ obj }) => (obj.enabled === 'true' ? true : obj.enabled === 'false' ? false : obj.enabled))
  @IsBoolean()
  enabled?: boolean;
}
