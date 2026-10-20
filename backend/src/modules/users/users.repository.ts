import { Injectable } from '@nestjs/common';
import { DataSource, In, type EntityManager } from 'typeorm';
import { toSkipTake, type PageRequest, type SortField } from '../../common';
import type { Role } from '../sources-provenance';
import { Role as RoleEntity } from './entities/role.entity';
import { User } from './entities/user.entity';
import { UserRole } from './entities/user-role.entity';
import { dbNamesFor, toPolicyRole } from './role-names';

export type UserSortField = 'email' | 'fullName' | 'createdAt';

const SORT_COLUMNS: Record<UserSortField, string> = {
  email: 'u.email',
  fullName: 'u.full_name',
  createdAt: 'u.created_at',
};

/** A user with role names, as the rest of the module works with it. */
export interface UserAccount {
  id: number;
  email: string;
  fullName: string;
  enabled: boolean;
  roles: Role[];
  createdAt: Date;
}

export interface UserCredentials extends UserAccount {
  passwordHash: string;
}

export interface UserFilter {
  q?: string;
  role?: Role;
  enabled?: boolean;
}

const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Data access for `users`, `roles` and `user_roles`. Every write accepts an
 * optional EntityManager so the service can run it inside a transaction.
 */
@Injectable()
export class UsersRepository {
  constructor(private readonly dataSource: DataSource) {}

  private users(manager?: EntityManager) {
    return (manager ?? this.dataSource.manager).getRepository(User);
  }

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    // password_hash is `select: false` on the entity, so it must be requested explicitly.
    const user = await this.users()
      .createQueryBuilder('u')
      .addSelect('u.password_hash')
      .where('u.email = :email', { email })
      .getOne();
    if (!user) return null;
    const [account] = await this.withRoles([user]);
    return { ...account, passwordHash: user.password_hash };
  }

  async findById(id: number, manager?: EntityManager): Promise<UserAccount | null> {
    const user = await this.users(manager).findOneBy({ id });
    if (!user) return null;
    const [account] = await this.withRoles([user], manager);
    return account;
  }

  async emailExists(email: string, manager?: EntityManager): Promise<boolean> {
    return (await this.users(manager).countBy({ email })) > 0;
  }

  async findPage(filter: UserFilter, page: PageRequest, sort: SortField<UserSortField>[]): Promise<[UserAccount[], number]> {
    const qb = this.users().createQueryBuilder('u');

    if (filter.q) {
      qb.andWhere('(u.email LIKE :q OR u.full_name LIKE :q)', { q: `%${escapeLike(filter.q)}%` });
    }
    if (filter.enabled !== undefined) {
      qb.andWhere('u.is_enabled = :enabled', { enabled: filter.enabled });
    }
    if (filter.role) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id = ur.roles_id WHERE ur.users_id = u.id AND r.name IN (:...roleNames))',
        { roleNames: dbNamesFor(filter.role) },
      );
    }

    sort.forEach((s, i) => (i === 0 ? qb.orderBy(SORT_COLUMNS[s.field], s.direction) : qb.addOrderBy(SORT_COLUMNS[s.field], s.direction)));
    const { skip, take } = toSkipTake(page);
    const [rows, total] = await qb.skip(skip).take(take).getManyAndCount();
    return [await this.withRoles(rows), total];
  }

  async create(data: { email: string; fullName: string; passwordHash: string }, manager: EntityManager): Promise<number> {
    const user = this.users(manager).create({
      email: data.email,
      full_name: data.fullName,
      password_hash: data.passwordHash,
      is_enabled: true,
    });
    const saved = await this.users(manager).save(user);
    return saved.id;
  }

  /** Replaces the user's roles with exactly `roles` (policy names; database aliases are resolved). */
  async setRoles(userId: number, roles: readonly Role[], manager: EntityManager): Promise<void> {
    const rows = await manager.getRepository(RoleEntity).findBy({ name: In(roles.flatMap(dbNamesFor)) });
    const roleIds = roles.map((role) => {
      // Prefer the policy spelling if both exist.
      const match = dbNamesFor(role)
        .map((name) => rows.find((r) => r.name.toLowerCase() === name))
        .find(Boolean);
      // Roles come from the schema/migrations; a missing one means the database is not set up.
      if (!match) throw new Error(`Role "${role}" is missing from the roles table`);
      return match.id;
    });
    await manager.getRepository(UserRole).delete({ users_id: userId });
    await manager.getRepository(UserRole).insert(roleIds.map((roles_id) => ({ users_id: userId, roles_id })));
  }

  async setPasswordHash(userId: number, passwordHash: string): Promise<void> {
    await this.users().update({ id: userId }, { password_hash: passwordHash });
  }

  async setEnabled(userId: number, enabled: boolean, manager: EntityManager): Promise<void> {
    await this.users(manager).update({ id: userId }, { is_enabled: enabled });
  }

  /**
   * Enabled administrators other than `excludeUserId`. Used to keep at least
   * one admin in the system. Raw SQL: a single aggregate over two joins.
   */
  async countOtherActiveAdmins(excludeUserId: number, manager?: EntityManager): Promise<number> {
    const rows: { total: string | number }[] = await (manager ?? this.dataSource.manager).query(
      `SELECT COUNT(DISTINCT u.id) AS total
         FROM users u
         JOIN user_roles ur ON ur.users_id = u.id
         JOIN roles r ON r.id = ur.roles_id
        WHERE r.name IN (?) AND u.is_enabled = 1 AND u.id <> ?`,
      [dbNamesFor('admin'), excludeUserId],
    );
    return Number(rows[0]?.total ?? 0);
  }

  async countActiveAdmins(): Promise<number> {
    return this.countOtherActiveAdmins(0);
  }

  /** Loads role names for a batch of users with one query (no N+1). */
  private async withRoles(users: User[], manager?: EntityManager): Promise<UserAccount[]> {
    if (users.length === 0) return [];
    const rows: { users_id: number; name: string }[] = await (manager ?? this.dataSource.manager).query(
      `SELECT ur.users_id, r.name
         FROM user_roles ur
         JOIN roles r ON r.id = ur.roles_id
        WHERE ur.users_id IN (?)
        ORDER BY r.id`,
      [users.map((u) => u.id)],
    );
    return users.map((u) => ({
      id: u.id,
      email: u.email,
      fullName: u.full_name,
      enabled: Boolean(u.is_enabled),
      roles: [
        ...new Set(
          rows
            .filter((r) => Number(r.users_id) === u.id)
            .map((r) => toPolicyRole(r.name))
            .filter((r): r is Role => r !== undefined),
        ),
      ],
      createdAt: u.created_at,
    }));
  }
}
