import { ValidationFailedError } from '../errors/domain-errors';

export interface PageMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

/** The single response envelope for every list endpoint. */
export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface PageRequest {
  page: number;
  limit: number;
}

/** `skip`/`take` for TypeORM (or OFFSET/LIMIT for raw SQL). */
export function toSkipTake({ page, limit }: PageRequest): { skip: number; take: number } {
  return { skip: (page - 1) * limit, take: limit };
}

export function toPaginated<T>(data: T[], totalItems: number, { page, limit }: PageRequest): Paginated<T> {
  return {
    data,
    meta: {
      page,
      limit,
      totalItems,
      totalPages: totalItems === 0 ? 0 : Math.ceil(totalItems / limit),
    },
  };
}

export type SortDirection = 'ASC' | 'DESC';

export interface SortField<F extends string = string> {
  field: F;
  direction: SortDirection;
}

/**
 * Turns `name,-updatedAt` into sort fields, accepting only whitelisted names.
 * The whitelist is what keeps user input out of ORDER BY clauses.
 */
export function parseSort<F extends string>(
  sort: string | undefined,
  allowed: readonly F[],
  fallback: SortField<F>[] = [],
): SortField<F>[] {
  if (!sort) return fallback;

  const fields = sort.split(',').map((raw) => {
    const descending = raw.startsWith('-');
    return { field: descending ? raw.slice(1) : raw, direction: (descending ? 'DESC' : 'ASC') as SortDirection };
  });

  const unknown = fields.filter((f) => !allowed.includes(f.field as F)).map((f) => f.field);
  if (unknown.length > 0) {
    throw new ValidationFailedError([
      { field: 'sort', messages: [`Unknown sort field(s): ${unknown.join(', ')}. Allowed: ${allowed.join(', ')}`] },
    ]);
  }

  return fields as SortField<F>[];
}
