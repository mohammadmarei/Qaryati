import type { CheckName, ConflictType, MissingField } from '../data-quality-rules';

export interface VillageRef {
  id: number;
  name: string | null;
}

/** The latest audit-log entry of a record: who entered or last changed this value, and when. */
export interface LastChange {
  action: string;
  userId: number | null;
  userName: string | null;
  at: string;
}

export interface ConflictValue {
  recordId: number;
  /** The disputed value: a population, a date (YYYY-MM-DD) or a distance in km. */
  value: number | string;
  source: { id: number; title: string } | null;
  verification: { id: number; status: string } | null;
  lastChange: LastChange | null;
}

export interface ConflictGroup {
  type: ConflictType;
  village: VillageRef;
  /** What makes these records "the same fact". */
  key: Record<string, string | number | null>;
  /** Which field disagrees. */
  field: 'population' | 'eventDate' | 'distanceKm';
  /** More than one value is still in play (not rejected by a reviewer). */
  open: boolean;
  values: ConflictValue[];
}

export interface DataIssue {
  check: CheckName;
  village: VillageRef;
  recordType: 'village' | 'population-record' | 'village-relation';
  recordId: number;
  message: string;
  details: Record<string, unknown>;
}

export interface IncompleteVillage {
  village: VillageRef & { governorateId: number | null };
  missing: MissingField[];
}

export interface DataQualitySummary {
  villages: { total: number; complete: number };
  openConflicts: Record<ConflictType, number>;
  issues: Record<CheckName, number>;
  missing: Record<MissingField, number>;
}
