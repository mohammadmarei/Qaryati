import type { Request } from 'express';

/**
 * Contract with the auth module (feature/auth).
 *
 * After verifying the JWT, the auth guard puts the caller on `request.user`
 * in this shape. The permissions guard only reads it; it never parses
 * tokens itself. Role names are the ones in `ROLES`.
 */
export interface AuthenticatedUser {
  id: number;
  roles: string[];
}

export type RequestWithUser = Request & { user?: AuthenticatedUser };

/** Returns the caller if the request carries a well-formed user, otherwise undefined. */
export function getAuthenticatedUser(req: RequestWithUser): AuthenticatedUser | undefined {
  const user = req.user;
  if (!user || typeof user.id !== 'number' || !Array.isArray(user.roles)) return undefined;
  return user;
}
