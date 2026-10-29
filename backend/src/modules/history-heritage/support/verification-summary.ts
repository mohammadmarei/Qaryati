import type { VerificationService } from '../../sources-provenance';

/** Review state of a record, as the verification service reports it. */
export type VerificationSummary = NonNullable<
  Awaited<ReturnType<VerificationService['summaryFor']>>
>;

export const iso = (d: Date | string): string => new Date(d).toISOString();
