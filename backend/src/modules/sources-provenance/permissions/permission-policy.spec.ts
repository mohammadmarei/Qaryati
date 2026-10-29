import { allowedRoles, can, CONTENT_RESOURCES, PERMISSION_MATRIX, RESOURCES, ROLES } from './permission-policy';

describe('permission policy', () => {
  it('covers every resource', () => {
    expect(Object.keys(PERMISSION_MATRIX).sort()).toEqual([...RESOURCES].sort());
  });

  it.each(CONTENT_RESOURCES)('%s: contributors create, editors update, reviewers verify, only admins delete', (resource) => {
    expect(allowedRoles(resource, 'create')).toEqual(['contributor', 'editor', 'admin']);
    expect(allowedRoles(resource, 'update')).toEqual(['editor', 'admin']);
    expect(allowedRoles(resource, 'verify')).toEqual(['reviewer', 'admin']);
    expect(allowedRoles(resource, 'delete')).toEqual(['admin']);
  });

  it('never lets a contributor verify or delete', () => {
    for (const resource of RESOURCES) {
      expect(can(['contributor'], resource, 'verify')).toBe(false);
      expect(can(['contributor'], resource, 'delete')).toBe(false);
    }
  });

  it('allows admins every action the matrix defines', () => {
    for (const resource of RESOURCES) {
      for (const action of Object.keys(PERMISSION_MATRIX[resource]) as (keyof (typeof PERMISSION_MATRIX)[typeof resource])[]) {
        expect(can(['admin'], resource, action)).toBe(true);
      }
    }
  });

  it('lets every role read the verification queue but only reviewers and admins decide', () => {
    for (const role of ROLES) expect(can([role], 'verification', 'read')).toBe(true);
    expect(can(['editor'], 'verification', 'verify')).toBe(false);
    expect(can(['reviewer'], 'verification', 'verify')).toBe(true);
  });

  it('keeps user management admin-only', () => {
    expect(can(['editor', 'reviewer', 'contributor'], 'user', 'update')).toBe(false);
  });

  it('grants the action if any of several roles allows it', () => {
    expect(can(['contributor', 'reviewer'], 'source', 'verify')).toBe(true);
  });

  it('denies unknown roles and actions the matrix does not define', () => {
    expect(can(['superuser'], 'source', 'create')).toBe(false);
    expect(can([], 'source', 'create')).toBe(false);
    expect(can(['admin'], 'source', 'read')).toBe(false);
  });
});

describe('audit-log permissions', () => {
  it('lets reviewers and admins read the change history, nobody write it', () => {
    expect(allowedRoles('audit-log', 'read')).toEqual(['reviewer', 'admin']);
    expect(can(['editor'], 'audit-log', 'read')).toBe(false);
    for (const action of ['create', 'update', 'delete'] as const) expect(allowedRoles('audit-log', action)).toEqual([]);
  });
});

describe('geo permissions', () => {
  it('lets every signed-in role use the geo lookups', () => {
    expect(allowedRoles('geo', 'read')).toEqual(['contributor', 'editor', 'reviewer', 'admin']);
    expect(can([], 'geo', 'read')).toBe(false);
  });
});

describe('data-quality permissions', () => {
  it('lets editors, reviewers and admins read the reports', () => {
    expect(allowedRoles('data-quality', 'read')).toEqual(['editor', 'reviewer', 'admin']);
    expect(can(['contributor'], 'data-quality', 'read')).toBe(false);
  });
});
