/**
 * The Source entity now lives in the sources-provenance module.
 * This re-export keeps existing imports working until every entity that
 * references Source has moved into its own module; then it can be deleted.
 */
export { Source } from '../modules/sources-provenance/entities/source.entity';
