import { CreateAuthTables1792454400000 } from './1792454400000-CreateAuthTables';
import { AddVillageSearchIndex1793232000000 } from './1793232000000-AddVillageSearchIndex';
import { OnePreferredNamePerVillage1795219200000 } from './1795219200000-OnePreferredNamePerVillage';
import { CreateCulturalPractices1795222800000 } from './1795222800000-CreateCulturalPractices';

/**
 * Every migration, oldest first. Listed explicitly (not by file glob) so the
 * same list works from TypeScript sources, compiled output and tests.
 * Add new migrations at the end; never edit one that has been merged.
 */
export const MIGRATIONS = [
  CreateAuthTables1792454400000,
  AddVillageSearchIndex1793232000000,
  OnePreferredNamePerVillage1795219200000,
  CreateCulturalPractices1795222800000,
];
