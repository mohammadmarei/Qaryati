import type { ErrorDetail } from '../../../common';

/**
 * Rules for the names of a village (course spec, section 1: current name, alternative spellings,
 * transliterations, former and historical names, meaning or origin). Pure functions, testable alone.
 *
 * - `current`: the name in use today. The preferred name, shown as the village name, is a current one.
 * - `alternative`: another spelling of the current name (Battir / Bittir).
 * - `transliteration`: the name written in another script, e.g. Latin letters.
 * - `former`: a name used before the current one.
 * - `historical`: a name found in historical sources (Ottoman registers, travellers, old maps).
 */
export const NAME_TYPES = ['current', 'alternative', 'transliteration', 'former', 'historical'] as const;
export type NameType = (typeof NAME_TYPES)[number];

/** Former and historical names are claims about the past, so they cite where they come from (ADR-0008). */
export const NAME_TYPES_NEEDING_SOURCE: readonly NameType[] = ['former', 'historical'];

export function checkPreferredIsCurrent(isPreferred: boolean, nameType: string | null): ErrorDetail | null {
  return isPreferred && nameType !== 'current'
    ? { field: 'isPreferred', messages: ['only a name of type "current" can be the preferred name'] }
    : null;
}

export function checkSourceForType(nameType: string | null, sourceId: number | null): ErrorDetail | null {
  return nameType !== null && (NAME_TYPES_NEEDING_SOURCE as readonly string[]).includes(nameType) && sourceId === null
    ? { field: 'sourceId', messages: [`sourceId is required for a ${nameType} name`] }
    : null;
}
