import { dbNamesFor, toPolicyRole } from './role-names';

describe('role names', () => {
  it('reads the schema spelling "administrator" as the policy role "admin"', () => {
    expect(toPolicyRole('administrator')).toBe('admin');
    expect(toPolicyRole('Admin')).toBe('admin');
    expect(toPolicyRole('editor')).toBe('editor');
  });

  it('ignores names the policy does not know', () => {
    expect(toPolicyRole('superuser')).toBeUndefined();
  });

  it('lists every database spelling of a role, policy name first', () => {
    expect(dbNamesFor('admin')).toEqual(['admin', 'administrator']);
    expect(dbNamesFor('reviewer')).toEqual(['reviewer']);
  });
});
