import type { EconomicActivity } from '../../entities/economic-activity.entity';
import { iso, type VerificationSummary } from '../../support/verification-summary';

/** Public shape of an economic activity. Columns are renamed to camelCase. */
export interface EconomicActivityResponse {
  id: number;
  villageId: number;
  nameAr: string | null;
  nameEng: string | null;
  sourceId: number | null;
  createdAt: string;
  verification: VerificationSummary | null;
}

export function toEconomicActivityResponse(
  activity: EconomicActivity,
  verification: VerificationSummary | null,
): EconomicActivityResponse {
  return {
    id: activity.id,
    villageId: activity.village_id,
    nameAr: activity.name_ar,
    nameEng: activity.name_eng,
    sourceId: activity.source_id,
    createdAt: iso(activity.created_at),
    verification,
  };
}
