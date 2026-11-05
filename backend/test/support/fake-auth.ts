import type { NextFunction, Request, Response } from 'express';

/**
 * Plays the auth guard's part, so no tokens are needed.
 * Reads `x-test-user: <id>:<role>[,<role>]` and sets `request.user`
 * exactly as the auth contract (AuthenticatedUser) describes.
 */
export function fakeAuth(req: Request, _res: Response, next: NextFunction) {
  const header = req.header('x-test-user');
  if (header) {
    const [id, roles] = header.split(':');
    (req as Request & { user?: unknown }).user = { id: Number(id), roles: roles.split(',') };
  }
  next();
}

/** Headers for supertest: `.set(asUser(5, 'editor'))`. */
export const asUser = (id: number, ...roles: string[]) => ({
  'x-test-user': `${id}:${roles.join(',')}`,
});

export const ADMIN = asUser(1, 'admin');
export const EDITOR = asUser(2, 'editor');
export const REVIEWER = asUser(3, 'reviewer');
export const CONTRIBUTOR = asUser(4, 'contributor');