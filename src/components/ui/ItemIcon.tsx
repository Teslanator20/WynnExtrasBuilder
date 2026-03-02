import { useCallback, useEffect, useMemo, useState } from 'react'
import type { Item, ItemType } from '../../data/items'
import {
  getNavigatorConnection,
  resolveItemIconCandidates,
  shouldDisableRemoteItemIcons,
} from '../../utils/itemIcons'

interface LoadedIcon {
  src: string
  pixelated: boolean
  index: number
}

export interface ItemIconProps {
  item?: Pick<Item, 'type' | 'icon'> | null
  itemType?: ItemType
  className?: string
  alt?: string
  title?: string
  includeFallback?: boolean
}

const BROKEN_ICON_URLS = new Set<string>()

export function ItemIcon({
  item,
  itemType,
  className = 'w-4 h-4',
  alt = '',
  title,
  includeFallback = true,
}: ItemIconProps) {
  const normalizedItem = useMemo<Pick<Item, 'type' | 'icon'> | null>(() => {
    if (item) return item
    if (!itemType) return null
    return { type: itemType, icon: undefined }
  }, [item, itemType])

  const disableRemote = shouldDisableRemoteItemIcons(getNavigatorConnection())

  const candidates = useMemo(() => {
    if (!normalizedItem) return []
    return resolveItemIconCandidates(normalizedItem, { disableRemote, includeFallback })
  }, [normalizedItem, disableRemote, includeFallback])

  const [candidateIndex, setCandidateIndex] = useState(0)
  const [loaded, setLoaded] = useState<LoadedIcon | null>(null)

  const candidateKey = useMemo(() => candidates.map((candidate) => candidate.src).join('|'), [candidates])

  const resetLoadingState = useCallback(() => {
    setCandidateIndex(0)
    setLoaded(null)
  }, [])

  const advanceCandidate = useCallback((index: number) => {
    setCandidateIndex(index)
  }, [])

  useEffect(() => {
    queueMicrotask(resetLoadingState)
  }, [candidateKey, resetLoadingState])

  useEffect(() => {
    if (!candidates.length) return
    if (loaded) return

    let nextIndex = candidateIndex
    while (nextIndex < candidates.length && BROKEN_ICON_URLS.has(candidates[nextIndex].src)) {
      nextIndex += 1
    }

    if (nextIndex >= candidates.length) return
    if (nextIndex !== candidateIndex) {
      queueMicrotask(() => advanceCandidate(nextIndex))
      return
    }

    const candidate = candidates[nextIndex]
    const image = new Image()
    let canceled = false

    const fail = () => {
      BROKEN_ICON_URLS.add(candidate.src)
      if (canceled) return
      setLoaded(null)
      advanceCandidate(nextIndex + 1)
    }

    image.onerror = fail
    image.onload = () => {
      Promise.resolve(image.decode?.())
        .catch(() => undefined)
        .finally(() => {
          if (canceled) return
          setLoaded({
            src: candidate.src,
            pixelated: candidate.pixelated,
            index: nextIndex,
          })
        })
    }
    image.src = candidate.src

    return () => {
      canceled = true
      image.onerror = null
      image.onload = null
    }
  }, [candidates, candidateIndex, loaded, advanceCandidate])

  if (!loaded) return null

  return (
    <img
      src={loaded.src}
      alt={alt}
      title={title}
      loading="lazy"
      decoding="async"
      className={`${className}${loaded.pixelated ? ' item-icon-pixel' : ''}`}
      onError={() => {
        BROKEN_ICON_URLS.add(loaded.src)
        setLoaded(null)
        advanceCandidate(loaded.index + 1)
      }}
    />
  )
}
