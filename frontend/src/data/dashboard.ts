import type { AuditAction, AuditLog, NotificationItem } from '@/types'

const logSeed: [string, AuditAction, AuditLog['entityType'], string, string, string][] = [
  ['u-1', 'login', 'session', 'Dashboard session', 'Signed in from Ramallah', '2025-10-02T08:12:00Z'],
  ['u-2', 'update', 'village', 'Battir', 'Updated heritage section (4 landmarks)', '2025-10-01T17:40:00Z'],
  ['u-3', 'approve', 'review', 'Submission sub-105', 'Approved source link for Sebastia', '2025-10-01T11:05:00Z'],
  ['u-5', 'create', 'source', 'Riwaq Registry', 'Added archive source', '2025-09-30T09:45:00Z'],
  ['u-4', 'create', 'village', 'Deir Istiya', 'Submitted new village profile for review', '2025-09-26T15:40:00Z'],
  ['u-2', 'update', 'population', 'Artas · 2017', 'Corrected census figure', '2025-09-20T16:00:00Z'],
  ['u-1', 'role-change', 'user', 'Maha Nassar', 'Role changed: contributor → editor', '2025-09-19T10:30:00Z'],
  ['u-7', 'approve', 'review', 'Submission sub-099', 'Approved heritage entry for Jifna', '2025-09-18T14:10:00Z'],
  ['u-2', 'publish', 'village', 'Sebastia', 'Published profile', '2025-09-18T12:00:00Z'],
  ['u-3', 'reject', 'review', 'Submission sub-097', 'Rejected: duplicate record', '2025-09-15T09:00:00Z'],
  ['u-5', 'update', 'heritage', 'Lifta · Ain Lifta', 'Expanded landmark description', '2025-09-10T09:00:00Z'],
  ['u-1', 'delete', 'source', 'Duplicate census entry', 'Removed duplicated source record', '2025-09-08T13:20:00Z'],
  ['u-2', 'update', 'village', 'Burqin', 'Updated coordinates', '2025-09-05T11:00:00Z'],
  ['u-8', 'create', 'heritage', 'Beit Ummar · Nabi Matta', 'Added landmark', '2025-08-15T10:00:00Z'],
  ['u-1', 'update', 'user', 'Khaled Odeh', 'Account deactivated', '2025-08-11T15:00:00Z'],
  ['u-3', 'reject', 'review', 'Submission sub-106', 'Rejected: no source provided', '2025-08-05T10:00:00Z'],
  ['u-5', 'publish', 'village', 'Jifna', 'Published profile', '2025-08-02T08:00:00Z'],
  ['u-2', 'create', 'population', 'Al-Auja · 2025', 'Added estimate', '2025-07-01T07:30:00Z'],
  ['u-1', 'login', 'session', 'Dashboard session', 'Signed in from Nablus', '2025-06-30T08:00:00Z'],
  ['u-7', 'approve', 'review', 'Submission sub-090', 'Approved facility list for Aboud', '2025-06-30T12:00:00Z'],
  ['u-2', 'update', 'village', 'Wadi Fukin', 'Added return event (1972)', '2025-06-18T14:00:00Z'],
  ['u-9', 'create', 'source', 'Oral interview — Artas', 'Uploaded interview reference', '2025-06-10T10:00:00Z'],
  ['u-1', 'create', 'user', 'Huda Qasem', 'Invited contributor', '2025-06-09T09:00:00Z'],
  ['u-2', 'update', 'village', 'Kifl Haris', 'Flagged for review', '2025-05-21T10:15:00Z'],
]

export const auditLogs: AuditLog[] = logSeed.map(([userId, action, entityType, entityLabel, details, at], i) => ({
  id: `log-${i + 1}`,
  userId,
  action,
  entityType,
  entityLabel,
  details,
  at,
  ip: `10.0.${(i * 7) % 255}.${(i * 13) % 255}`,
}))

export const notifications: NotificationItem[] = [
  {
    id: 'n-1',
    title: { en: '3 submissions awaiting review', ar: '3 مساهمات بانتظار المراجعة' },
    body: { en: 'Deir Istiya, Sinjil and Battir need a reviewer.', ar: 'دير استيا وسنجل وبتير بحاجة إلى مراجع.' },
    at: '2025-10-02T07:30:00Z',
    read: false,
    href: '/dashboard/reviews',
  },
  {
    id: 'n-2',
    title: { en: 'Kifl Haris flagged', ar: 'تم وضع علامة على كفل حارس' },
    body: { en: 'A record was marked as needing review.', ar: 'تم تحديد سجل بأنه بحاجة إلى مراجعة.' },
    at: '2025-10-01T14:00:00Z',
    read: false,
    href: '/dashboard/villages',
  },
  {
    id: 'n-3',
    title: { en: 'New source added', ar: 'تمت إضافة مصدر جديد' },
    body: { en: 'Maha Nassar added the Riwaq registry.', ar: 'أضافت مها نصار سجل رواق.' },
    at: '2025-09-30T09:45:00Z',
    read: true,
    href: '/dashboard/sources',
  },
]
