import { isRole, type Role } from '../sources-provenance';

/*
 * Role names in the `roles` table vs. the names of the permission policy (ADR-0004).
 *
 * The database schema (qaryati schema.sql) seeds the admin role as
 * `administrator`, while the policy and the API use `admin`. Both spellings are
 * accepted in the database; the rest of the application only ever sees policy names.
 */
const DB_ALIASES: Readonly<Record<string, Role>> = {
  administrator: 'admin',
};

/** Policy role for a `roles.name` value, or undefined for names the policy does not know. */
export function toPolicyRole(dbName: string): Role | undefined {
  const name = dbName.trim().toLowerCase();
  return isRole(name) ? name : DB_ALIASES[name];
}

/** Every `roles.name` value that means `role`, the policy name first. */
export function dbNamesFor(role: Role): string[] {
  return [role, ...Object.keys(DB_ALIASES).filter((alias) => DB_ALIASES[alias] === role)];
}
