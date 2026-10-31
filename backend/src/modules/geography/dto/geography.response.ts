import type { GeographyWarning } from '../geography-rules';
import type { VerificationSummary } from './village-relation.response';

/** The geographic facts of one village. Missing values are `null` ("not documented"), never `0`. */
export interface GeographyResponse {
  villageId: number;
  currentName: string;
  latitude: number | null;
  longitude: number | null;
  elevationMeters: number | null;
  landAreaDunums: number | null;
  governorateId: number | null;
  administrativeArea: string | null;
  recordStatus: string | null;
  /** Gaps to fill, with the same names as `missing` in the village profile. */
  missing: ('coordinates' | 'elevation' | 'landArea')[];
  warnings: GeographyWarning[];
  verification: VerificationSummary | null;
}

/** A suggestion from the external geo provider. Nothing is saved: an editor confirms it with `PATCH` (ADR-0008, decision 11). */
export interface GeographySuggestionsResponse {
  villageId: number;
  provider: string;
  cached: boolean;
  elevation: {
    currentMeters: number | null;
    suggestedMeters: number | null;
    differenceMeters: number | null;
    /** The current value differs from the provider's by more than 100 m. */
    differsFromProvider: boolean;
  };
}
