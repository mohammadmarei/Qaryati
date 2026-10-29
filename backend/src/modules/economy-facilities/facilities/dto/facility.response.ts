import { parseCount } from '../../economy-rules';
import type { Facility } from '../../entities/facility.entity';
import { iso, type VerificationSummary } from '../../support/verification-summary';

/** Public shape of a facility. Columns are renamed to camelCase. */
export interface FacilityResponse {
  id: number;
  villageId: number;
  nameAr: string;
  nameEng: string | null;
  type: string | null;
  /** `null` means "not documented", never zero (ADR-0008, decision 7). */
  count: number | null;
  sourceId: number | null;
  /**
   * True when another record of the same village, name and type reports a different count.
   * Both records are kept side by side; the API never picks a winner silently (ADR-0008).
   */
  conflicting: boolean;
  createdAt: string;
  updatedAt: string;
  verification: VerificationSummary | null;
}

export function toFacilityResponse(
  facility: Facility,
  conflicting: boolean,
  verification: VerificationSummary | null,
): FacilityResponse {
  return {
    id: facility.id,
    villageId: facility.village_id,
    nameAr: facility.name_ar,
    nameEng: facility.name_eng,
    type: facility.type,
    count: parseCount(facility.count),
    sourceId: facility.source_id,
    conflicting,
    createdAt: iso(facility.created_at),
    updatedAt: iso(facility.updated_at),
    verification,
  };
}
