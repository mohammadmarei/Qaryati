import type { VerificationService } from '../../sources-provenance';
import type { PopulationRecord } from '../entities/population-record.entity';

/** Review state of a record, as the verification service reports it. */
export type VerificationSummary = NonNullable<
  Awaited<ReturnType<VerificationService['summaryFor']>>
>;

/** Public shape of a population record. Columns are renamed to camelCase. */
export interface PopulationRecordResponse {
  id: number;
  villageId: number;
  referenceYear: number;
  population: number;
  typeOfFigure: string | null;
  sourceId: number | null;
  notes: string | null;
  /**
   * True when another record for the same village, year and kind of figure
   * reports a different value. Conflicting records are kept side by side;
   * the API never picks a winner silently (ADR-0005).
   */
  conflicting: boolean;
  createdAt: string;
  updatedAt: string;
  verification: VerificationSummary | null;
}

const iso = (d: Date | string): string => new Date(d).toISOString();

export function toPopulationRecordResponse(
  record: PopulationRecord,
  conflicting: boolean,
  verification: VerificationSummary | null,
): PopulationRecordResponse {
  return {
    id: record.id,
    villageId: record.village_id,
    referenceYear: record.reference_year,
    population: record.population,
    typeOfFigure: record.type_of_figure,
    sourceId: record.source_id,
    notes: record.notes,
    conflicting,
    createdAt: iso(record.created_at),
    updatedAt: iso(record.updated_at),
    verification,
  };
}
