// Public API of the auth module. Other modules import from here only.
export * from './auth.module';
export { Authenticated } from './authenticated.decorator';
export { StrictRateLimit } from './rate-limit';
export type { AccessTokenPayload } from './auth.service';
export type { AuthResponse } from './dto/auth.dto';
