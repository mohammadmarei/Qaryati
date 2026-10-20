import 'reflect-metadata';
import type { DataSource } from 'typeorm';
import { BusinessRuleError, ConflictError, NotFoundError } from '../../common';
import { FakeUsersRepository } from '../../../test/support/fake-users.repository';
import { PasswordHasher } from './password-hasher';
import type { UsersRepository } from './users.repository';
import { UsersService } from './users.service';

describe('UsersService', () => {
  let repo: FakeUsersRepository;
  let service: UsersService;
  const dataSource = { transaction: (fn: (m: unknown) => unknown) => fn({}) } as unknown as DataSource;
  // Hashing is covered by its own tests; a trivial hasher keeps these fast.
  const hasher = { hash: async (p: string) => `hashed:${p}`, verify: async () => true } as unknown as PasswordHasher;

  const newUser = (email: string, roles: ('admin' | 'editor' | 'contributor')[]) =>
    service.create({ email, fullName: 'Test User', password: 'password-123', roles });

  beforeEach(() => {
    repo = new FakeUsersRepository();
    service = new UsersService(dataSource, repo as unknown as UsersRepository, hasher);
  });

  it('creates users with lowercased emails and the given roles, without exposing the hash', async () => {
    const user = await newUser('  Sara@Example.com ', ['editor']);
    expect(user).toMatchObject({ email: 'sara@example.com', roles: ['editor'], enabled: true });
    expect(user).not.toHaveProperty('passwordHash');
    expect(repo.rows.get(user.id)?.passwordHash).toBe('hashed:password-123');
  });

  it('rejects a duplicate email', async () => {
    await newUser('sara@example.com', ['editor']);
    await expect(newUser('SARA@example.com', ['contributor'])).rejects.toMatchObject({ code: 'USER_EMAIL_TAKEN' });
  });

  it('turns a unique-index violation from a concurrent insert into the same conflict', async () => {
    jest.spyOn(repo, 'create').mockRejectedValueOnce(Object.assign(new Error('dup'), { driverError: { code: 'ER_DUP_ENTRY' } }));
    await expect(newUser('race@example.com', ['contributor'])).rejects.toBeInstanceOf(ConflictError);
  });

  describe('last admin rule', () => {
    it('refuses to demote or disable the only enabled admin', async () => {
      const admin = await newUser('admin@example.com', ['admin']);
      await expect(service.updateRoles(admin.id, ['editor'])).rejects.toMatchObject({ code: 'LAST_ADMIN' });
      await expect(service.setEnabled(admin.id, false)).rejects.toBeInstanceOf(BusinessRuleError);
    });

    it('allows it once another enabled admin exists', async () => {
      const first = await newUser('first@example.com', ['admin']);
      await newUser('second@example.com', ['admin']);
      expect((await service.updateRoles(first.id, ['editor'])).roles).toEqual(['editor']);
    });

    it('does not count disabled admins', async () => {
      const first = await newUser('first@example.com', ['admin']);
      const second = await newUser('second@example.com', ['admin']);
      await service.setEnabled(second.id, false);
      await expect(service.setEnabled(first.id, false)).rejects.toMatchObject({ code: 'LAST_ADMIN' });
    });

    it('lets an admin keep the admin role while adding others', async () => {
      const admin = await newUser('admin@example.com', ['admin']);
      expect((await service.updateRoles(admin.id, ['admin', 'reviewer'])).roles).toEqual(['admin', 'reviewer']);
    });
  });

  it('reports unknown users as 404', async () => {
    await expect(service.setEnabled(42, false)).rejects.toBeInstanceOf(NotFoundError);
  });

  it('knows whether an enabled admin exists', async () => {
    expect(await service.hasActiveAdmin()).toBe(false);
    await newUser('admin@example.com', ['admin']);
    expect(await service.hasActiveAdmin()).toBe(true);
  });
});
