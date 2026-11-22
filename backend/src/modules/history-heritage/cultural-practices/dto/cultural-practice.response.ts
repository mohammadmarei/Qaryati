import type { CulturalPractice } from '../../entities/cultural-practice.entity';
import { iso, type VerificationSummary } from '../../support/verification-summary';

/** Public shape of a cultural practice. Columns are renamed to camelCase. */
export interface CulturalPracticeResponse {
  id: number;
  villageId: number;
  category: string;
  nameAr: string;
  nameEng: string | null;
  descriptionAr: string | null;
  descriptionEng: string | null;
  sourceId: number | null;
  createdAt: string;
  updatedAt: string;
  verification: VerificationSummary | null;
}

export function toCulturalPracticeResponse(p: CulturalPractice, verification: VerificationSummary | null): CulturalPracticeResponse {
  return {
    id: p.id,
    villageId: p.village_id,
    category: p.category,
    nameAr: p.name_ar,
    nameEng: p.name_eng,
    descriptionAr: p.description_ar,
    descriptionEng: p.description_eng,
    sourceId: p.source_id,
    createdAt: iso(p.created_at),
    updatedAt: iso(p.updated_at),
    verification,
  };
}
