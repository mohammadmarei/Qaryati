import { Body, Controller, Get, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { CurrentUser, type AuthenticatedUser } from '../sources-provenance';
import type { UserResponse } from '../users';
import { AuthService } from './auth.service';
import { Authenticated } from './authenticated.decorator';
import { LoginDto, RegisterDto, type AuthResponse } from './dto/auth.dto';
import { StrictRateLimit } from './rate-limit';

/** `/api/v1/auth` — sign-up, sign-in and the current user. */
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Creates a contributor account and signs it in. */
  @Post('register')
  @StrictRateLimit()
  register(@Body() dto: RegisterDto): Promise<AuthResponse> {
    return this.auth.register(dto);
  }

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @StrictRateLimit()
  login(@Body() dto: LoginDto): Promise<AuthResponse> {
    return this.auth.login(dto);
  }

  @Get('me')
  @Authenticated()
  me(@CurrentUser() user: AuthenticatedUser): Promise<UserResponse> {
    return this.auth.me(user.id);
  }
}
