import type { Source } from '../../entities/source.entity';
import type { VerificationSummary } from '../../verification/dto/verification.response';

/** Public shape of a source. Columns are renamed to camelCase; nothing internal is exposed. */
export interface SourceResponse {
  id: number;
  title: string;
  type: string | null;
  author: string | null;
  organization: string | null;
  url: string | null;
  reference: string | null;
  publicationDate: string | null;
  accessedAt: string | null;
  notes: { ar: string | null; en: string | null };
  createdAt: string;
  /** Current review state; null only for sources created before verification existed. */
  verification: VerificationSummary | null;
}

const iso = (d: Date | string | null): string | null => (d === null ? null : new Date(d).toISOString());

export function toSourceResponse(source: Source, verification: VerificationSummary | null): SourceResponse {
  return {
    id: source.id,
    title: source.title,
    type: source.source_type,
    author: source.author,
    organization: source.organization,
    url: source.url,
    reference: source.reference,
    publicationDate: source.publication_date,
    accessedAt: iso(source.accessed_at),
    notes: { ar: source.notes_ar, en: source.notes_eng },
    createdAt: iso(source.created_at) as string,
    verification,
  };
}

/** How many records cite a source, per kind of data. */
export interface SourceUsageResponse {
  sourceId: number;
  total: number;
  usedBy: Record<string, number>;
}
