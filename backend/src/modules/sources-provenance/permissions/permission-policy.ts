/**
 * Who may do what with each kind of village data.
 *
 * This is the single source of truth for authorization rules (ADR-0004).
 * The auth module proves *who* the caller is and which roles they hold;
 * this policy decides *what* those roles allow. Controllers declare the
 * permission they need with `@RequirePermission(resource, action)`.
 */

/** Roles agreed by the team; the names match the `roles` table. */
export const ROLES = ['admin', 'editor', 'reviewer', 'contributor'] as const;
export type Role = (typeof ROLES)[number];

export const ACTIONS = ['create', 'update', 'delete', 'verify', 'read'] as const;
export type Action = (typeof ACTIONS)[number];

/**
 * Every kind of data the policy covers. Content resources use the same names
 * as `verification.entity_type`, so a record's type is written the same way
 * everywhere.
 */
export const CONTENT_RESOURCES = [
  'village',
  'village-name',
  'village-relation',
  'population-record',
  'historical-event',
  'landmark',
  'cultural-practice',
  'agricultural-product',
  'economic-activity',
  'facility',
  'source',
] as const;
export type ContentResource = (typeof CONTENT_RESOURCES)[number];

export const RESOURCES = [...CONTENT_RESOURCES, 'verification', 'user', 'audit-log', 'geo', 'data-quality'] as const;
export type Resource = (typeof RESOURCES)[number];

type Rule = Partial<Record<Action, readonly Role[]>>;

/**
 * Village content: anyone on the team can contribute, editors curate,
 * reviewers verify, and only admins remove data.
 * Reading published content needs no permission (public endpoints).
 */
const CONTENT_RULE: Rule = {
  create: ['contributor', 'editor', 'admin'],
  update: ['editor', 'admin'],
  delete: ['admin'],
  verify: ['reviewer', 'admin'],
};

export const PERMISSION_MATRIX: Readonly<Record<Resource, Rule>> = {
  ...(Object.fromEntries(CONTENT_RESOURCES.map((r) => [r, CONTENT_RULE])) as Record<ContentResource, Rule>),
  // The verification queue is internal: every signed-in role may see it,
  // only reviewers and admins may decide.
  verification: {
    read: ['contributor', 'editor', 'reviewer', 'admin'],
    verify: ['reviewer', 'admin'],
  },
  // Accounts and role assignment (enforced by the auth module).
  user: {
    read: ['admin'],
    create: ['admin'],
    update: ['admin'],
    delete: ['admin'],
  },
  // The change history (ADR-0006): reviewers need it to check what changed
  // before they verify; nobody may write it through the API.
  'audit-log': {
    read: ['reviewer', 'admin'],
  },
  // Lookups in the external map service (ADR-0007): any signed-in role, so
  // anonymous traffic cannot use up the provider.
  geo: {
    read: ['contributor', 'editor', 'reviewer', 'admin'],
  },
  // Data-quality reports (ADR-0008): conflicts for reviewers, gaps for editors.
  'data-quality': {
    read: ['editor', 'reviewer', 'admin'],
  },
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

/** Roles allowed to perform `action` on `resource` (empty if nobody may). */
export function allowedRoles(resource: Resource, action: Action): readonly Role[] {
  return PERMISSION_MATRIX[resource][action] ?? [];
}

/** True if at least one of the caller's roles allows the action. Unknown role names are ignored. */
export function can(roles: readonly string[], resource: Resource, action: Action): boolean {
  const allowed = allowedRoles(resource, action);
  return roles.some((r) => isRole(r) && allowed.includes(r));
}
