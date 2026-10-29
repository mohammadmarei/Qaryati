import type { HistoricalEvent } from '../../entities/historical-event.entity';
import { iso, type VerificationSummary } from '../../support/verification-summary';

/** Public shape of a historical event. Columns are renamed to camelCase. */
export interface HistoricalEventResponse {
  id: number;
  villageId: number;
  titleAr: string;
  titleEng: string | null;
  descriptionAr: string | null;
  descriptionEng: string | null;
  /** `YYYY-MM-DD`, or `null` when the date is not documented (ADR-0008, decision 7). */
  eventDate: string | null;
  sourceId: number | null;
  /**
   * True when another record of the same village and title gives a different date.
   * Both records are kept side by side; the API never picks a winner silently (ADR-0008).
   */
  conflicting: boolean;
  createdAt: string;
  updatedAt: string;
  verification: VerificationSummary | null;
}

export function toHistoricalEventResponse(
  event: HistoricalEvent,
  conflicting: boolean,
  verification: VerificationSummary | null,
): HistoricalEventResponse {
  return {
    id: event.id,
    villageId: event.village_id,
    titleAr: event.title_ar,
    titleEng: event.title_eng,
    descriptionAr: event.description_ar,
    descriptionEng: event.description_eng,
    eventDate: event.event_date,
    sourceId: event.source_id,
    conflicting,
    createdAt: iso(event.created_at),
    updatedAt: iso(event.updated_at),
    verification,
  };
}
