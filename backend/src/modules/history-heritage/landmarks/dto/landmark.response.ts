import type { Landmark } from '../../entities/landmark.entity';
import { iso, type VerificationSummary } from '../../support/verification-summary';

/** Public shape of a landmark. Columns are renamed to camelCase; the `images` column is exposed as `imageUrl`. */
export interface LandmarkResponse {
  id: number;
  villageId: number;
  nameAr: string;
  nameEng: string | null;
  type: string | null;
  descriptionAr: string | null;
  descriptionEng: string | null;
  /** `null` when the landmark has no image; the frontend then shows a text-only card. */
  imageUrl: string | null;
  sourceId: number | null;
  createdAt: string;
  updatedAt: string;
  verification: VerificationSummary | null;
}

export function toLandmarkResponse(
  landmark: Landmark,
  verification: VerificationSummary | null,
): LandmarkResponse {
  return {
    id: landmark.id,
    villageId: landmark.village_id,
    nameAr: landmark.name_ar,
    nameEng: landmark.name_eng,
    type: landmark.type,
    descriptionAr: landmark.description_ar,
    descriptionEng: landmark.description_eng,
    imageUrl: landmark.images,
    sourceId: landmark.source_id,
    createdAt: iso(landmark.created_at),
    updatedAt: iso(landmark.updated_at),
    verification,
  };
}
