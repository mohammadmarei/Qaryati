import type { Role } from '@/types'

/** The demo accounts of qaryati_seed.sql, used by the "sign in as" buttons (local demo only). */
export const DEMO_ACCOUNTS: Record<Role, { email: string; password: string }> = {
  admin: { email: 'admin@qaryati.test', password: 'admin-demo-2026' },
  editor: { email: 'editor@qaryati.test', password: 'editor-demo-2026' },
  reviewer: { email: 'reviewer@qaryati.test', password: 'reviewer-demo-2026' },
  contributor: { email: 'contributor@qaryati.test', password: 'contributor-demo-2026' },
}
