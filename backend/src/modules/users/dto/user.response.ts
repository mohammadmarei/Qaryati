import type { UserAccount } from '../users.repository';

/** Public shape of an account. The password hash never leaves the repository layer. */
export interface UserResponse {
  id: number;
  email: string;
  fullName: string;
  enabled: boolean;
  roles: string[];
  createdAt: string;
}

export function toUserResponse(user: UserAccount): UserResponse {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    enabled: user.enabled,
    roles: user.roles,
    createdAt: new Date(user.createdAt).toISOString(),
  };
}
