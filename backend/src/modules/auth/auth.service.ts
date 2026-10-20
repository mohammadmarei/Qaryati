import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ForbiddenError, UnauthenticatedError } from '../../common';
import { AppConfigService } from '../../core/config/app-config.service';
import { PasswordHasher, toUserResponse, UsersService, type UserAccount, type UserResponse } from '../users';
import type { AuthResponse, LoginDto, RegisterDto } from './dto/auth.dto';

/** Claims inside an access token. Roles are informational; the guard reloads them from the database. */
export interface AccessTokenPayload {
  sub: number;
  roles: string[];
}

@Injectable()
export class AuthService {
  // Hash of a random value, compared against when the email is unknown so both
  // paths take the same time and the response time does not reveal registered emails.
  private dummyHash?: Promise<string>;

  constructor(
    private readonly users: UsersService,
    private readonly hasher: PasswordHasher,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {}

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const user = await this.users.create({ email: dto.email, fullName: dto.fullName, password: dto.password, roles: ['contributor'] });
    return this.issue(user);
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const credentials = await this.users.findCredentials(dto.email);
    if (!credentials) {
      await this.hasher.verify(dto.password, await this.getDummyHash());
      throw invalidCredentials();
    }
    if (!(await this.hasher.verify(dto.password, credentials.passwordHash))) throw invalidCredentials();

    // Checked only after the password, so the account state is not revealed to someone guessing.
    if (!credentials.enabled) throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');

    const { passwordHash, ...account } = credentials;
    // Seeded bcrypt hashes are upgraded to scrypt the first time the password is known.
    if (this.hasher.needsRehash(passwordHash)) await this.users.rehashPassword(account.id, dto.password);
    return this.issue(toUserResponse(account));
  }

  async me(userId: number): Promise<UserResponse> {
    return this.users.get(userId);
  }

  /**
   * Verifies a bearer token and returns the current account.
   * The account is reloaded so a disabled user or a role change takes effect
   * immediately instead of when the token expires.
   */
  async authenticate(token: string): Promise<UserAccount> {
    let payload: AccessTokenPayload;
    try {
      payload = await this.jwt.verifyAsync<AccessTokenPayload & object>(token);
    } catch (err) {
      if ((err as Error).name === 'TokenExpiredError') throw new UnauthenticatedError('The access token has expired', 'TOKEN_EXPIRED');
      throw new UnauthenticatedError('The access token is invalid', 'INVALID_TOKEN');
    }

    const id = Number(payload.sub);
    const account = Number.isInteger(id) && id > 0 ? await this.users.findAccount(id) : null;
    if (!account) throw new UnauthenticatedError('The access token is invalid', 'INVALID_TOKEN');
    if (!account.enabled) throw new ForbiddenError('This account has been disabled', 'ACCOUNT_DISABLED');
    return account;
  }

  private async issue(user: UserResponse): Promise<AuthResponse> {
    const payload: AccessTokenPayload = { sub: user.id, roles: user.roles };
    const accessToken = await this.jwt.signAsync(payload);
    return { accessToken, tokenType: 'Bearer', expiresIn: this.config.auth.jwtExpiresInSeconds, user };
  }

  private getDummyHash(): Promise<string> {
    this.dummyHash ??= this.hasher.hash(crypto.randomUUID());
    return this.dummyHash;
  }
}

function invalidCredentials(): UnauthenticatedError {
  return new UnauthenticatedError('Email or password is incorrect', 'INVALID_CREDENTIALS');
}
