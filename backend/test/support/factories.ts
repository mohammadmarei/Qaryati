import type { PopulationRecord } from '../../src/modules/population/entities/population-record.entity';
import type { Source } from '../../src/modules/sources-provenance/entities/source.entity';
import type { Village } from '../../src/modules/village/entities/village.entity';

/** Complete rows with sensible defaults; override only what the test cares about. */

export const makeVillage = (o: Partial<Village> = {}): Village =>
  ({
    id: 1,
    current_name: 'سنجل',
    english_name: 'Sinjil',
    name_origin_ar: null,
    name_origin_eng: null,
    arabic_description: null,
    eng_description: null,
    historical_overview_ar: null,
    historical_overview_eng: null,
    latitude: null,
    longitude: null,
    governorate_id: null,
    administrative_area: null,
    elevation_meters: null,
    land_area_dunums: null,
    image: null,
    alt_image: null,
    record_status: 'draft',
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-01T00:00:00Z'),
    ...o,
  }) as unknown as Village;

export const makeSource = (o: Partial<Source> = {}): Source =>
  ({
    id: 1,
    title: 'Census of Palestine 1931',
    source_type: 'census',
    author: 'E. Mills',
    organization: null,
    url: null,
    reference: null,
    publication_date: '1932-01-01',
    accessed_at: null,
    notes_ar: null,
    notes_eng: null,
    created_at: new Date('2026-10-01T00:00:00Z'),
    ...o,
  }) as unknown as Source;

export const makePopulationRecord = (o: Partial<PopulationRecord> = {}): PopulationRecord =>
  ({
    id: 1,
    village_id: 1,
    reference_year: 1931,
    population: 540,
    source_id: 1,
    type_of_figure: 'census',
    notes: null,
    created_at: new Date('2026-10-01T00:00:00Z'),
    updated_at: new Date('2026-10-01T00:00:00Z'),
    ...o,
  }) as unknown as PopulationRecord;