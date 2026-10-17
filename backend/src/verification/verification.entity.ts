/**
 * The Verification entity now lives in the sources-provenance module.
 * This re-export keeps existing imports working; it can be deleted once
 * nothing imports this path.
 */
export { Verification } from '../modules/sources-provenance/entities/verification.entity';
