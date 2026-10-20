import type { Role } from '../../src/modules/sources-provenance';
import type { UserAccount, UserCredentials, UserFilter } from '../../src/modules/users/users.repository';

/** In-memory stand-in for UsersRepository, so auth tests need no MySQL. */
export class FakeUsersRepository {
  rows = new Map<number, UserCredentials>();
  private nextId = 1;

  async findCredentialsByEmail(email: string): Promise<UserCredentials | null> {
    return [...this.rows.values()].find((u) => u.email === email) ?? null;
  }
  async findById(id: number): Promise<UserAccount | null> {
    const row = this.rows.get(id);
    if (!row) return null;
    const { passwordHash: _, ...account } = row;
    return { ...account, roles: [...account.roles] };
  }
  async emailExists(email: string) {
    return [...this.rows.values()].some((u) => u.email === email);
  }
  async findPage(filter: UserFilter, page: { page: number; limit: number }): Promise<[UserAccount[], number]> {
    const all = [...this.rows.values()].filter((u) => !filter.role || u.roles.includes(filter.role));
    const slice = all.slice((page.page - 1) * page.limit, page.page * page.limit);
    return [(await Promise.all(slice.map((u) => this.findById(u.id)))) as UserAccount[], all.length];
  }
  async create(data: { email: string; fullName: string; passwordHash: string }) {
    const id = this.nextId++;
    this.rows.set(id, { id, ...data, enabled: true, roles: [], createdAt: new Date() });
    return id;
  }
  async setRoles(userId: number, roles: readonly Role[]) {
    this.rows.get(userId)!.roles = [...roles];
  }
  async setPasswordHash(userId: number, passwordHash: string) {
    this.rows.get(userId)!.passwordHash = passwordHash;
  }
  async setEnabled(userId: number, enabled: boolean) {
    this.rows.get(userId)!.enabled = enabled;
  }
  async countOtherActiveAdmins(excludeUserId: number) {
    return [...this.rows.values()].filter((u) => u.id !== excludeUserId && u.enabled && u.roles.includes('admin')).length;
  }
  async countActiveAdmins() {
    return this.countOtherActiveAdmins(0);
  }
}

/** Enough of TypeORM's DataSource for the users module: transactions and `forFeature` repositories. */
export const fakeDataSource = {
  query: jest.fn(),
  transaction: (fn: (manager: unknown) => unknown) => fn({}),
  entityMetadatas: [],
  options: { type: 'mysql' },
  getRepository: () => ({}),
};
