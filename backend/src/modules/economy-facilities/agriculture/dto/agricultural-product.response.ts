import type { AgriculturalProduct } from '../../entities/agricultural-product.entity';
import type { VillageAgriculturalProduct } from '../../entities/village-agricultural-product.entity';
import type { VerificationSummary } from '../../support/verification-summary';

/** Public shape of a catalogue entry. */
export interface AgriculturalProductResponse {
  id: number;
  nameAr: string;
  nameEng: string | null;
  descriptionAr: string | null;
  descriptionEng: string | null;
  verification: VerificationSummary | null;
}

export function toAgriculturalProductResponse(
  product: AgriculturalProduct,
  verification: VerificationSummary | null,
): AgriculturalProductResponse {
  return {
    id: product.id,
    nameAr: product.name_ar,
    nameEng: product.name_eng,
    descriptionAr: product.description_ar,
    descriptionEng: product.description_eng,
    verification,
  };
}

/** A product grown in one village: the catalogue entry plus the source of this claim. */
export interface VillageProductResponse {
  villageId: number;
  productId: number;
  nameAr: string;
  nameEng: string | null;
  descriptionAr: string | null;
  descriptionEng: string | null;
  sourceId: number | null;
}

export function toVillageProductResponse(
  link: VillageAgriculturalProduct,
  product: AgriculturalProduct,
): VillageProductResponse {
  return {
    villageId: link.village_id,
    productId: link.product_id,
    nameAr: product.name_ar,
    nameEng: product.name_eng,
    descriptionAr: product.description_ar,
    descriptionEng: product.description_eng,
    sourceId: link.source_id,
  };
}
