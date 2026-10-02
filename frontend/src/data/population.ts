import type { PopulationKind, PopulationRecord } from '@/types'

/*
 * Illustrative population series. Values are generated from rough anchors
 * for the demo and must not be cited as real statistics.
 */

interface Anchor {
  villageId: string
  /** Approximate size in 1922. */
  base1922?: number
  /** Approximate size in 2017. */
  base2017?: number
  /** Depopulated villages stop after 1945. */
  endsAt?: number
}

const anchors: Anchor[] = [
  { villageId: 'battir', base1922: 540, base2017: 4500 },
  { villageId: 'sebastia', base1922: 570, base2017: 3200 },
  { villageId: 'lifta', base1922: 1450, endsAt: 1945 },
  { villageId: 'taybeh', base1922: 960, base2017: 1400 },
  { villageId: 'burqin', base1922: 1200, base2017: 7000 },
  { villageId: 'artas', base1922: 450, base2017: 4100 },
  { villageId: 'arraba', base1922: 2200, base2017: 10700 },
  { villageId: 'aboud', base1922: 650, base2017: 2300 },
  { villageId: 'jifna', base1922: 380, base2017: 2000 },
  { villageId: 'kifl-haris', base1922: 500, base2017: 3600 },
  { villageId: 'deir-istiya', base1922: 600, base2017: 3700 },
  { villageId: 'aqraba', base1922: 1300, base2017: 10500 },
  { villageId: 'al-jib', base1922: 300, base2017: 5000 },
  { villageId: 'beit-ummar', base1922: 900, base2017: 17000 },
  { villageId: 'bani-naim', base1922: 1100, base2017: 23000 },
  { villageId: 'al-auja', base2017: 5100 },
  { villageId: 'tammun', base1922: 1200, base2017: 14000 },
  { villageId: 'deir-al-ghusun', base1922: 900, base2017: 9800 },
  { villageId: 'kafr-thulth', base1922: 500, base2017: 4800 },
  { villageId: 'khuzaa', base1922: 400, base2017: 11000 },
  { villageId: 'al-zawaida', base2017: 24000 },
  { villageId: 'nabi-saleh', base1922: 150, base2017: 600 },
  { villageId: 'sinjil', base1922: 900, base2017: 6300 },
  { villageId: 'wadi-fukin', base1922: 250, base2017: 1300 },
]

const round = (n: number) => Math.round(n / 10) * 10

const series: { year: number; kind: PopulationKind; sourceId: string; factor: (a: Anchor) => number | undefined }[] = [
  { year: 1922, kind: 'census', sourceId: 'src-census-1922', factor: (a) => a.base1922 },
  { year: 1931, kind: 'census', sourceId: 'src-census-1931', factor: (a) => (a.base1922 ? a.base1922 * 1.24 : undefined) },
  { year: 1945, kind: 'estimate', sourceId: 'src-village-stats-1945', factor: (a) => (a.base1922 ? a.base1922 * 1.62 : undefined) },
  { year: 1997, kind: 'census', sourceId: 'src-arij', factor: (a) => (a.base2017 ? a.base2017 * 0.62 : undefined) },
  { year: 2007, kind: 'census', sourceId: 'src-pcbs-2007', factor: (a) => (a.base2017 ? a.base2017 * 0.81 : undefined) },
  { year: 2017, kind: 'census', sourceId: 'src-pcbs-2017', factor: (a) => a.base2017 },
  { year: 2025, kind: 'estimate', sourceId: 'src-pcbs-2017', factor: (a) => (a.base2017 ? a.base2017 * 1.14 : undefined) },
]

export const populationRecords: PopulationRecord[] = anchors.flatMap((a) =>
  series
    .filter((s) => !a.endsAt || s.year <= a.endsAt)
    .map((s) => ({ s, value: s.factor(a) }))
    .filter((x): x is { s: (typeof series)[number]; value: number } => typeof x.value === 'number')
    .map(({ s, value }) => ({
      id: `pop-${a.villageId}-${s.year}`,
      villageId: a.villageId,
      year: s.year,
      population: round(value),
      kind: s.kind,
      sourceId: s.sourceId,
      note: s.kind === 'estimate' ? 'Projected / estimated figure' : undefined,
    })),
)
