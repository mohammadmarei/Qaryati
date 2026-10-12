import { useState } from 'react'
import type { Village } from '@/types'
import { photoFor } from '@/data/images'
import { cn } from '@/utils/cn'
import { VillageArt } from './VillageArt'

/**
 * A village cover photo. If the image cannot be loaded (offline, blocked),
 * it falls back to the village's generated landscape illustration.
 */
export function VillagePhoto({
  village,
  src,
  alt,
  className,
  imgClassName,
  eager,
}: {
  village: Pick<Village, 'id' | 'art'> & Partial<Pick<Village, 'coverImage'>>
  src?: string
  alt: string
  className?: string
  imgClassName?: string
  eager?: boolean
}) {
  const [failed, setFailed] = useState(false)
  return (
    <div className={cn('overflow-hidden bg-mint', className)}>
      {failed ? (
        <VillageArt seed={village.id} scene={village.art.scene} palette={village.art.palette} label={alt} />
      ) : (
        <img
          src={src ?? (village.coverImage || photoFor(village))}
          alt={alt}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          onError={() => setFailed(true)}
          className={cn('h-full w-full object-cover', imgClassName)}
        />
      )}
    </div>
  )
}
