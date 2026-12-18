import { useEffect, useMemo, useRef, useState } from 'react'

export type SortDir = 'asc' | 'desc'

/**
 * Sorts `items` by `sortValue`, but freezes row order until the caller
 * explicitly changes the sort key/direction or the set of item ids changes
 * (added/removed/filtered in or out). An item's fields updating in place
 * (e.g. status changing after a background refresh) does NOT reshuffle
 * rows — only `toggleSort` or a membership change does.
 */
export function useFrozenSort<T, K extends string>({
  items,
  getId,
  sortValue,
  initialSortKey,
  initialSortDir = 'desc',
  ascKeys = [],
}: {
  items: T[]
  getId: (item: T) => string
  sortValue: (item: T, key: K) => string | number
  initialSortKey: K
  initialSortDir?: SortDir
  /** Sort keys that should default to ascending (rather than descending) the first time they're selected. */
  ascKeys?: K[]
}) {
  const [sortKey, setSortKey] = useState<K>(initialSortKey)
  const [sortDir, setSortDir] = useState<SortDir>(initialSortDir)

  const itemsById = useMemo(() => new Map(items.map((item) => [getId(item), item])), [items, getId])
  const idsKey = useMemo(() => items.map(getId).sort().join(','), [items, getId])

  function sortIds(list: T[], key: K, dir: SortDir): string[] {
    const copy = [...list]
    copy.sort((a, b) => {
      const va = sortValue(a, key)
      const vb = sortValue(b, key)
      const cmp = va < vb ? -1 : va > vb ? 1 : 0
      return dir === 'asc' ? cmp : -cmp
    })
    return copy.map(getId)
  }

  const [orderedIds, setOrderedIds] = useState<string[]>(() =>
    sortIds(items, initialSortKey, initialSortDir)
  )
  const trackingRef = useRef({ sortKey, sortDir, idsKey })

  useEffect(() => {
    const prev = trackingRef.current
    const changed = prev.sortKey !== sortKey || prev.sortDir !== sortDir || prev.idsKey !== idsKey
    if (changed) {
      setOrderedIds(sortIds(items, sortKey, sortDir))
      trackingRef.current = { sortKey, sortDir, idsKey }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortKey, sortDir, idsKey, items])

  const sorted = useMemo(
    () => orderedIds.map((id) => itemsById.get(id)).filter((item): item is T => !!item),
    [orderedIds, itemsById]
  )

  function toggleSort(key: K) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortKey(key)
      setSortDir(ascKeys.includes(key) ? 'asc' : 'desc')
    }
  }

  return { sorted, sortKey, sortDir, toggleSort }
}
