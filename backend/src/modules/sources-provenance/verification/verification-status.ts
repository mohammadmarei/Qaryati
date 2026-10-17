/**
 * Review states of a record (ADR-0004):
 *
 *   pending ──verify──▶ verified
 *      │                   │
 *      └──reject──▶ rejected
 *
 * Any change to a verified or rejected record sends it back to `pending`,
 * so changed data is never shown as verified without a new review.
 */
export const VERIFICATION_STATUSES = ['pending', 'verified', 'rejected'] as const;
export type VerificationStatus = (typeof VERIFICATION_STATUSES)[number];

/** Outcomes a reviewer can choose. */
export const VERIFICATION_DECISIONS = ['verified', 'rejected'] as const;
export type VerificationDecision = (typeof VERIFICATION_DECISIONS)[number];
