import type { Village } from '@/types'
import { hashString } from '@/utils/misc'

/** Photography used across the site (Unsplash). */
export const images = {
  hero: 'https://images.unsplash.com/photo-1722405259311-82620732ce6b?auto=format&fit=crop&w=1800&q=88',
  battir: 'https://images.unsplash.com/photo-1722405259660-694b8b6d328f?auto=format&fit=crop&w=1200&q=85',
  sebastia: 'https://images.unsplash.com/photo-1696884317396-6f044f71902c?auto=format&fit=crop&w=1200&q=85',
  arraba: 'https://images.unsplash.com/photo-1722405259370-c64dbf4ea5ad?auto=format&fit=crop&w=1200&q=85',
  olive: 'https://images.unsplash.com/photo-1596084653707-80d7e9dae0b7?auto=format&fit=crop&w=1200&q=85',
  valley: 'https://images.unsplash.com/photo-1636385927808-8177f1c8f570?auto=format&fit=crop&w=1200&q=85',
}

const assigned: Record<string, string> = {
  battir: images.battir,
  sebastia: images.sebastia,
  arraba: images.arraba,
  'al-jib': images.valley,
  lifta: images.valley,
  aboud: images.olive,
  'deir-al-ghusun': images.olive,
  'kafr-thulth': images.olive,
}

const pool = [images.battir, images.sebastia, images.arraba, images.olive, images.valley, images.hero]

/** Cover photo for a village; unassigned villages get a stable pick from the pool. */
export const photoFor = (v: Pick<Village, 'id'>) => assigned[v.id] ?? pool[hashString(v.id) % pool.length]
