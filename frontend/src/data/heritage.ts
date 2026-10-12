import type { HeritageEntry } from '@/types'
import { villages } from './villages'

/**
 * Flattened content blocks for the "History & Heritage" manager,
 * derived from the village profiles so both views stay consistent.
 */
export const heritageEntries: HeritageEntry[] = villages.flatMap((v) => {
  const entries: HeritageEntry[] = [
    {
      id: `he-${v.id}-bg`,
      section: 'background',
      villageId: v.id,
      title: { en: `${v.name.en} — historical overview`, ar: `${v.name.ar} — لمحة تاريخية` },
      body: v.history.overview,
      updatedAt: v.updatedAt,
    },
    ...v.historicalNames.map((n, i) => ({
      id: `he-${v.id}-n${i}`,
      section: 'names' as const,
      villageId: v.id,
      title: n.name,
      body: { ar: '', en: '' },
      period: n.period,
      updatedAt: v.updatedAt,
    })),
    ...v.heritage.map((h) => ({
      id: `he-${h.id}`,
      section: 'landmarks' as const,
      villageId: v.id,
      title: h.name,
      body: h.description,
      category: h.kind,
      updatedAt: v.updatedAt,
    })),
    ...v.culture.map((c) => ({
      id: `he-${c.id}`,
      section: 'culture' as const,
      villageId: v.id,
      title: c.title,
      body: c.description,
      updatedAt: v.updatedAt,
    })),
    {
      id: `he-${v.id}-agri`,
      section: 'agriculture',
      villageId: v.id,
      title: {
        en: v.agriculture.crops.map((c) => c.en).join(', '),
        ar: v.agriculture.crops.map((c) => c.ar).join('، '),
      },
      body: v.agriculture.practices ?? {
        en: v.agriculture.crops.map((c) => c.practices?.en).filter(Boolean).join(' '),
        ar: v.agriculture.crops.map((c) => c.practices?.ar).filter(Boolean).join(' '),
      },
      updatedAt: v.updatedAt,
    },
    ...v.facilities.map((f) => ({
      id: `he-${f.id}`,
      section: 'facilities' as const,
      villageId: v.id,
      title: f.name,
      body: { en: f.count ? `${f.count} in operation` : 'In operation', ar: f.count ? `العدد: ${f.count}` : 'قيد العمل' },
      category: f.kind,
      updatedAt: v.updatedAt,
    })),
  ]
  return entries
})
