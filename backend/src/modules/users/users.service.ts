import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { BusinessRuleError, ConflictError, NotFoundError, parseSort, toPaginated, type Paginated } from '../../common';
import type { Role } from '../sources-provenance';
import { USER_SORT_FIELDS, type ListUsersQueryDto } from './dto/list-users-query.dto';
import { toUserResponse, type UserResponse } from './dto/user.response';
import { PasswordHasher } from './password-hasher';
import { UsersRepository, type UserAccount, type UserCredentials } from './users.repository';

export interface NewUser {
  email: string;
  fullName: string;
  password: string;
  roles: Role[];
}

const isDuplicateKey = (err: unknown) => {
  const e = err as { code?: string; driverError?: { code?: string } } | null;
  return e?.code === 'ER_DUP_ENTRY' || e?.driverError?.code === 'ER_DUP_ENTRY';
};

/**
 * Accounts and role assignment. Business rules:
 * - an email belongs to one account (409 USER_EMAIL_TAKEN);
 * - the system always keeps at least one enabled admin (422 LAST_ADMIN).
 */
@Injectable()
export class UsersService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
  ) {}

  async list(query: ListUsersQueryDto): Promise<Paginated<UserResponse>> {
    const sort = parseSort(query.sort, USER_SORT_FIELDS, [{ field: 'createdAt', direction: 'DESC' }]);
    const [rows, total] = await this.users.findPage({ q: query.q, role: query.role, enabled: query.enabled }, query, sort);
    return toPaginated(rows.map(toUserResponse), total, query);
  }

  async get(id: number): Promise<UserResponse> {
    return toUserResponse(await this.require(id));
  }

  /** The account behind a token, or null if it no longer exists. Used by the auth module. */
  findAccount(id: number): Promise<UserAccount | null> {
    return this.users.findById(id);
  }

  /** Includes the password hash; only the auth module should call it. */
  findCredentials(email: string): Promise<UserCredentials | null> {
    return this.users.findCredentialsByEmail(email.trim().toLowerCase());
  }

  /** Replaces a stored hash with one made by the current algorithm (after a verified login). */
  async rehashPassword(id: number, password: string): Promise<void> {
    await this.users.setPasswordHash(id, await this.hasher.hash(password));
  }

  async create(input: NewUser): Promise<UserResponse> {
    const email = input.email.trim().toLowerCase();
    // Hash outside the transaction: it is the slow part and needs no lock.
    const passwordHash = await this.hasher.hash(input.password);

    let id: number;
    try {
      id = await this.dataSource.transaction(async (manager) => {
        if (await this.users.emailExists(email, manager)) throw emailTaken();
        const newId = await this.users.create({ email, fullName: input.fullName.trim(), passwordHash }, manager);
        await this.users.setRoles(newId, input.roles, manager);
        return newId;
      });
    } catch (err) {
      // Two requests with the same email can both pass the check; the unique index decides.
      if (isDuplicateKey(err)) throw emailTaken();
      throw err;
    }
    return this.get(id);
  }

  async updateRoles(id: number, roles: Role[]): Promise<UserResponse> {
    await this.dataSource.transaction(async (manager) => {
      const user = await this.require(id, manager);
      if (user.enabled && user.roles.includes('admin') && !roles.includes('admin')) {
        await this.ensureAnotherAdmin(id, manager);
      }
      await this.users.setRoles(id, roles, manager);
    });
    return this.get(id);
  }

  async setEnabled(id: number, enabled: boolean): Promise<UserResponse> {
    await this.dataSource.transaction(async (manager) => {
      const user = await this.require(id, manager);
      if (!enabled && user.enabled && user.roles.includes('admin')) {
        await this.ensureAnotherAdmin(id, manager);
      }
      await this.users.setEnabled(id, enabled, manager);
    });
    return this.get(id);
  }

  /** True if at least one enabled admin exists (used to bootstrap the first admin). */
  async hasActiveAdmin(): Promise<boolean> {
    return (await this.users.countActiveAdmins()) > 0;
  }

  private async require(id: number, manager?: EntityManager): Promise<UserAccount> {
    const user = await this.users.findById(id, manager);
    if (!user) throw new NotFoundError('User', id, 'USER_NOT_FOUND');
    return user;
  }

  private async ensureAnotherAdmin(id: number, manager: EntityManager): Promise<void> {
    if ((await this.users.countOtherActiveAdmins(id, manager)) === 0) {
      throw new BusinessRuleError('The system must keep at least one enabled admin', 'LAST_ADMIN');
    }
  }
}

function emailTaken(): ConflictError {
  return new ConflictError('An account with this email already exists', 'USER_EMAIL_TAKEN');
}
