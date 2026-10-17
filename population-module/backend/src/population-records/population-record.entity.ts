/**
 * The PopulationRecord entity now lives in the population module.
 * This re-export keeps existing imports working; it can be deleted once nothing imports it.
 */
export { PopulationRecord } from '../modules/population/entities/population-record.entity';
