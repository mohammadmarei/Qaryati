import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { IsPassword, normalizeEmail, type UserResponse } from '../../users';

/** Body of `POST /auth/register`. Self-registered accounts always start as contributors. */
export class RegisterDto {
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @MinLength(2)
  @MaxLength(255)
  fullName!: string;

  @IsPassword()
  password!: string;
}

/** Body of `POST /auth/login`. No strength rules here: they would leak what the policy is to guessers. */
export class LoginDto {
  @Transform(normalizeEmail)
  @IsEmail()
  @MaxLength(255)
  email!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  password!: string;
}

/** Returned by register and login. Clients send `Authorization: Bearer <accessToken>`. */
export interface AuthResponse {
  accessToken: string;
  tokenType: 'Bearer';
  /** Lifetime of the token in seconds. */
  expiresIn: number;
  user: UserResponse;
}
