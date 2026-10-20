import { ArrayNotEmpty, ArrayUnique, IsArray, IsBoolean, IsIn } from 'class-validator';
import { ROLES, type Role } from '../../sources-provenance';

/** Body of `PATCH /users/:id/roles`: the complete new set of roles. */
export class UpdateUserRolesDto {
  @IsArray()
  @ArrayNotEmpty()
  @ArrayUnique()
  @IsIn(ROLES, { each: true })
  roles!: Role[];
}

/** Body of `PATCH /users/:id/status`: a disabled user can no longer sign in. */
export class UpdateUserStatusDto {
  @IsBoolean()
  enabled!: boolean;
}
