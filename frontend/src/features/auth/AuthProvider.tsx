import { createContext, useCallback, useMemo, useState, type ReactNode } from 'react'
import type { Role, User } from '@/types'
import { demoAccounts, users } from '@/data/users'
import { storage } from '@/utils/storage'
import { sleep, uid } from '@/utils/misc'

/*
 * Local demo authentication.
 * There is no server, token or real credential check — accounts live in
 * `src/data/users.ts` and in the browser for accounts "registered" here.
 */

const SESSION_KEY = 'qaryati.session'
const REGISTERED_KEY = 'qaryati.registered'

interface RegisteredAccount {
  email: string
  password: string
  user: User
}

export type LoginResult = { ok: true; user: User } | { ok: false; error: 'invalid' }

export interface AuthValue {
  user: User | null
  login: (email: string, password: string, remember: boolean) => Promise<LoginResult>
  loginAsRole: (role: Role) => User
  register: (name: string, email: string, password: string) => Promise<{ ok: boolean; error?: 'exists' }>
  logout: () => void
  updateUser: (patch: Partial<Pick<User, 'name' | 'email' | 'organization'>>) => void
}

// eslint-disable-next-line react-refresh/only-export-components
export const AuthContext = createContext<AuthValue | null>(null)

const readRegistered = () => storage.getJSON<RegisteredAccount[]>(REGISTERED_KEY, [])

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => storage.getJSON<User | null>(SESSION_KEY, null))
  const [remember, setRemember] = useState(() => storage.get(SESSION_KEY) !== null)

  const persist = useCallback((u: User | null, keep: boolean) => {
    if (u && keep) storage.setJSON(SESSION_KEY, u)
    else storage.remove(SESSION_KEY)
  }, [])

  const login = useCallback<AuthValue['login']>(
    async (email, password, keep) => {
      await sleep(750) // simulated latency so loading states are visible
      const normalized = email.trim().toLowerCase()
      const demo = demoAccounts.find((a) => a.email === normalized && a.password === password)
      const found = demo ? users.find((u) => u.id === demo.userId) : readRegistered().find((a) => a.email === normalized && a.password === password)?.user
      if (!found) return { ok: false, error: 'invalid' }
      setUser(found)
      setRemember(keep)
      persist(found, keep)
      return { ok: true, user: found }
    },
    [persist],
  )

  const loginAsRole = useCallback<AuthValue['loginAsRole']>(
    (role) => {
      const u = users.find((x) => x.role === role && x.active) ?? users[0]
      setUser(u)
      setRemember(true)
      persist(u, true)
      return u
    },
    [persist],
  )

  const register = useCallback<AuthValue['register']>(async (name, email, password) => {
    await sleep(900)
    const normalized = email.trim().toLowerCase()
    const existing = readRegistered()
    if (existing.some((a) => a.email === normalized) || demoAccounts.some((a) => a.email === normalized)) {
      return { ok: false, error: 'exists' }
    }
    const now = new Date().toISOString()
    // Public registration always creates a contributor; roles are assigned by admins.
    const newUser: User = { id: uid('u'), name: name.trim(), email: normalized, role: 'contributor', active: true, createdAt: now, lastActiveAt: now }
    storage.setJSON(REGISTERED_KEY, [...existing, { email: normalized, password, user: newUser }])
    return { ok: true }
  }, [])

  const logout = useCallback(() => {
    setUser(null)
    persist(null, false)
  }, [persist])

  const updateUser = useCallback<AuthValue['updateUser']>(
    (patch) => {
      setUser((u) => {
        if (!u) return u
        const next = { ...u, ...patch }
        persist(next, remember)
        return next
      })
    },
    [persist, remember],
  )

  const value = useMemo(() => ({ user, login, loginAsRole, register, logout, updateUser }), [user, login, loginAsRole, register, logout, updateUser])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
