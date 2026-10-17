import type { Verification } from '../../entities/verification.entity';

/** Short form embedded in other resources, e.g. a source's `verification` field. */
export interface VerificationSummary {
  status: string;
  verifiedAt: string | null;
}

export interface VerificationResponse {
  id: number;
  entityType: string;
  entityId: number;
  status: string;
  notes: string | null;
  verifiedBy: number | null;
  verifiedAt: string | null;
}

const iso = (d: Date | string | null): string | null => (d === null ? null : new Date(d).toISOString());

export function toVerificationResponse(v: Verification): VerificationResponse {
  return {
    id: v.id,
    entityType: v.entity_type,
    entityId: v.entity_id,
    status: v.status,
    notes: v.notes,
    verifiedBy: v.verified_by,
    verifiedAt: iso(v.verified_at),
  };
}

export function toVerificationSummary(v: Verification): VerificationSummary {
  return { status: v.status, verifiedAt: iso(v.verified_at) };
}
