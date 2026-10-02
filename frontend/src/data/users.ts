import type { User } from '@/types'

/** Fictional team members for the demo dashboard. */
export const users: User[] = [
  { id: 'u-1', name: 'Lina Haddad', email: 'lina.haddad@qaryati.demo', role: 'admin', active: true, createdAt: '2024-11-02T09:00:00Z', lastActiveAt: '2025-10-02T08:12:00Z', organization: 'Qaryati' },
  { id: 'u-2', name: 'Omar Khalil', email: 'omar.khalil@qaryati.demo', role: 'editor', active: true, createdAt: '2024-11-20T09:00:00Z', lastActiveAt: '2025-10-01T17:40:00Z', organization: 'Qaryati' },
  { id: 'u-3', name: 'Rana Awad', email: 'rana.awad@qaryati.demo', role: 'reviewer', active: true, createdAt: '2025-01-08T09:00:00Z', lastActiveAt: '2025-10-01T11:05:00Z', organization: 'Birzeit University (volunteer)' },
  { id: 'u-4', name: 'Yousef Barghouti', email: 'yousef.b@qaryati.demo', role: 'contributor', active: true, createdAt: '2025-02-14T09:00:00Z', lastActiveAt: '2025-09-29T19:22:00Z' },
  { id: 'u-5', name: 'Maha Nassar', email: 'maha.nassar@qaryati.demo', role: 'editor', active: true, createdAt: '2025-03-01T09:00:00Z', lastActiveAt: '2025-09-30T09:45:00Z', organization: 'Qaryati' },
  { id: 'u-6', name: 'Khaled Odeh', email: 'khaled.odeh@qaryati.demo', role: 'contributor', active: false, createdAt: '2025-03-22T09:00:00Z', lastActiveAt: '2025-06-11T14:00:00Z' },
  { id: 'u-7', name: 'Sara Mansour', email: 'sara.mansour@qaryati.demo', role: 'reviewer', active: true, createdAt: '2025-04-05T09:00:00Z', lastActiveAt: '2025-09-27T10:30:00Z', organization: 'An-Najah University (volunteer)' },
  { id: 'u-8', name: 'Ahmad Saleh', email: 'ahmad.saleh@qaryati.demo', role: 'contributor', active: true, createdAt: '2025-05-17T09:00:00Z', lastActiveAt: '2025-09-25T16:10:00Z' },
  { id: 'u-9', name: 'Huda Qasem', email: 'huda.qasem@qaryati.demo', role: 'contributor', active: true, createdAt: '2025-06-09T09:00:00Z', lastActiveAt: '2025-09-20T12:00:00Z' },
  { id: 'u-10', name: 'Tariq Jaber', email: 'tariq.jaber@qaryati.demo', role: 'contributor', active: false, createdAt: '2025-07-01T09:00:00Z', lastActiveAt: '2025-07-15T08:00:00Z' },
]

export const userById = (id: string) => users.find((u) => u.id === id)

/** Accounts accepted by the local demo login. */
export const demoAccounts = [
  { email: 'lina.haddad@qaryati.demo', password: 'qaryati123', userId: 'u-1' },
  { email: 'omar.khalil@qaryati.demo', password: 'qaryati123', userId: 'u-2' },
  { email: 'rana.awad@qaryati.demo', password: 'qaryati123', userId: 'u-3' },
]
