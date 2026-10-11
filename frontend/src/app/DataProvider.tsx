import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type {
  AuditAction,
  AuditLog,
  HeritageEntry,
  PopulationRecord,
  ReviewStatus,
  Source,
  Submission,
  User,
  Village,
} from '@/types'
import { villages as seedVillages } from '@/data/villages'
import { populationRecords as seedPopulation } from '@/data/population'
import { sources as seedSources } from '@/data/sources'
import { users as seedUsers } from '@/data/users'
import { submissions as seedSubmissions } from '@/data/reviews'
import { auditLogs as seedLogs } from '@/data/dashboard'
import { heritageEntries as seedHeritage } from '@/data/heritage'
import { useAuth } from '@/hooks/useAuth'
import { storage } from '@/utils/storage'
import { uid } from '@/utils/misc'

/*
 * In-browser mock data store.
 *
 * Every dashboard action mutates this local state only (persisted to
 * localStorage so the demo survives a refresh). Replace these functions with
 * API calls when a backend becomes available.
 */

interface DataState {
  villages: Village[]
  population: PopulationRecord[]
  sources: Source[]
  users: User[]
  submissions: Submission[]
  auditLogs: AuditLog[]
  heritage: HeritageEntry[]
}

export interface DataApi extends DataState {
  saveVillage: (v: Village, mode: 'create' | 'update') => void
  deleteVillage: (id: string) => void
  savePopulation: (r: PopulationRecord) => void
  deletePopulation: (id: string) => void
  /** Replace the full population series of one village (used by the village form). */
  setVillagePopulation: (villageId: string, records: PopulationRecord[]) => void
  addSubmission: (s: Omit<Submission, 'id' | 'submittedAt' | 'submittedBy' | 'history' | 'status'>) => void
  saveSource: (s: Source) => void
  deleteSource: (id: string) => void
  saveHeritage: (h: HeritageEntry) => void
  deleteHeritage: (id: string) => void
  reviewSubmission: (id: string, status: ReviewStatus, note?: string) => void
  updateUser: (id: string, patch: Partial<User>) => void
  resetDemoData: () => void
}

// eslint-disable-next-line react-refresh/only-export-components
export const DataContext = createContext<DataApi | null>(null)

// v2: historical-name periods became a single date and nearby places are picked from a list.
const STORE_KEY = 'qaryati.demo-data.v2'

const seed = (): DataState => ({
  villages: seedVillages,
  population: seedPopulation,
  sources: seedSources,
  users: seedUsers,
  submissions: seedSubmissions,
  auditLogs: seedLogs,
  heritage: seedHeritage,
})

const upsert = <T extends { id: string }>(list: T[], item: T) =>
  list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? item : x)) : [item, ...list]

export function DataProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [state, setState] = useState<DataState>(() => storage.getJSON<DataState | null>(STORE_KEY, null) ?? seed())

  useEffect(() => {
    storage.setJSON(STORE_KEY, state)
  }, [state])

  const actorId = user?.id ?? 'u-1'

  const withLog = useCallback(
    (s: DataState, action: AuditAction, entityType: AuditLog['entityType'], entityLabel: string, details: string): DataState => ({
      ...s,
      auditLogs: [
        { id: uid('log'), userId: actorId, action, entityType, entityLabel, details: `${details} (demo)`, at: new Date().toISOString(), ip: '127.0.0.1' },
        ...s.auditLogs,
      ],
    }),
    [actorId],
  )

  const api = useMemo<DataApi>(
    () => ({
      ...state,
      saveVillage: (v, mode) =>
        setState((s) => withLog({ ...s, villages: upsert(s.villages, v) }, mode, 'village', v.name.en, mode === 'create' ? 'Created village profile' : 'Edited village profile')),
      deleteVillage: (id) =>
        setState((s) => {
          const v = s.villages.find((x) => x.id === id)
          return withLog(
            { ...s, villages: s.villages.filter((x) => x.id !== id), population: s.population.filter((p) => p.villageId !== id) },
            'delete',
            'village',
            v?.name.en ?? id,
            'Deleted village profile',
          )
        }),
      savePopulation: (r) =>
        setState((s) => {
          const exists = s.population.some((p) => p.id === r.id)
          const v = s.villages.find((x) => x.id === r.villageId)
          return withLog({ ...s, population: upsert(s.population, r) }, exists ? 'update' : 'create', 'population', `${v?.name.en ?? r.villageId} · ${r.year}`, exists ? 'Edited population record' : 'Added population record')
        }),
      deletePopulation: (id) =>
        setState((s) => {
          const r = s.population.find((p) => p.id === id)
          return withLog({ ...s, population: s.population.filter((p) => p.id !== id) }, 'delete', 'population', `${r?.villageId ?? ''} · ${r?.year ?? ''}`, 'Deleted population record')
        }),
      setVillagePopulation: (villageId, records) =>
        setState((s) => ({ ...s, population: [...s.population.filter((p) => p.villageId !== villageId), ...records] })),
      addSubmission: (sub) =>
        setState((s) => {
          const now = new Date().toISOString()
          const created: Submission = { ...sub, id: uid('sub'), submittedAt: now, submittedBy: actorId, status: 'pending', history: [{ at: now, by: actorId, action: 'submitted' }] }
          return { ...s, submissions: [created, ...s.submissions] }
        }),
      saveSource: (src) =>
        setState((s) => {
          const exists = s.sources.some((x) => x.id === src.id)
          return withLog({ ...s, sources: upsert(s.sources, src) }, exists ? 'update' : 'create', 'source', src.title, exists ? 'Edited source' : 'Added source')
        }),
      deleteSource: (id) =>
        setState((s) => {
          const src = s.sources.find((x) => x.id === id)
          return withLog({ ...s, sources: s.sources.filter((x) => x.id !== id) }, 'delete', 'source', src?.title ?? id, 'Deleted source')
        }),
      saveHeritage: (h) =>
        setState((s) => {
          const exists = s.heritage.some((x) => x.id === h.id)
          return withLog({ ...s, heritage: upsert(s.heritage, h) }, exists ? 'update' : 'create', 'heritage', h.title.en, exists ? `Edited ${h.section} entry` : `Added ${h.section} entry`)
        }),
      deleteHeritage: (id) =>
        setState((s) => {
          const h = s.heritage.find((x) => x.id === id)
          return withLog({ ...s, heritage: s.heritage.filter((x) => x.id !== id) }, 'delete', 'heritage', h?.title.en ?? id, 'Deleted entry')
        }),
      reviewSubmission: (id, status, note) =>
        setState((s) => {
          const sub = s.submissions.find((x) => x.id === id)
          if (!sub) return s
          const now = new Date().toISOString()
          const updated: Submission = { ...sub, status, history: [...sub.history, { at: now, by: actorId, action: status, note }] }
          let villages = s.villages
          if (status === 'approved') {
            villages = villages.map((v) => (v.id === sub.villageId ? { ...v, verification: 'verified', status: 'published', updatedAt: now } : v))
          }
          const action: AuditAction = status === 'approved' ? 'approve' : status === 'rejected' ? 'reject' : 'update'
          return withLog({ ...s, villages, submissions: s.submissions.map((x) => (x.id === id ? updated : x)) }, action, 'review', `Submission ${id}`, note ? `${status}: ${note}` : status)
        }),
      updateUser: (id, patch) =>
        setState((s) => {
          const u = s.users.find((x) => x.id === id)
          if (!u) return s
          const details = patch.role && patch.role !== u.role ? `Role changed: ${u.role} → ${patch.role}` : patch.active !== undefined && patch.active !== u.active ? (patch.active ? 'Account activated' : 'Account deactivated') : 'Profile updated'
          return withLog({ ...s, users: s.users.map((x) => (x.id === id ? { ...x, ...patch } : x)) }, patch.role && patch.role !== u.role ? 'role-change' : 'update', 'user', u.name, details)
        }),
      resetDemoData: () => setState(seed()),
    }),
    [state, withLog, actorId],
  )

  return <DataContext.Provider value={api}>{children}</DataContext.Provider>
}
