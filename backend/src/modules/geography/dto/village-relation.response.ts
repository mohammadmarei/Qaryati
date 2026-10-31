import type { VerificationService } from '../../sources-provenance';
import type { RelationWarning } from '../geography-rules';

/** Review state of a record, as the verification service reports it. */
export type VerificationSummary = NonNullable<Awaited<ReturnType<VerificationService['summaryFor']>>>;

export interface NearbyVillage {
  id: number;
  currentName: string;
  englishName: string | null;
}

/**
 * Public shape of a "nearby village" link. `nearbyVillage` is the village at the other end, seen from the
 * village the request is about (a link is one fact in either direction, so a list shows it from both sides).
 */
export interface VillageRelationResponse {
  id: number;
  villageId: number;
  relatedVillageId: number;
  nearbyVillage: NearbyVillage | null;
  distanceKm: number | null;
  description: string | null;
  sourceId: number | null;
  /** Another link between the same two villages reports a distance that differs by more than 10 % (ADR-0008). */
  conflicting: boolean;
  /** Plausibility flags: the record is allowed, but a reviewer should look at it. */
  warnings: RelationWarning[];
  verification: VerificationSummary | null;
}
