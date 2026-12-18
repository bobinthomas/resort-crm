'use client'

import { useEffect, useState } from 'react'

export const DEFAULT_ROOMS_PACKAGES = [
  'Deluxe Room',
  'Premium Villa',
  'Poolside Suite',
  'Weekend Getaway Package',
  'Dining Experience',
  'Wellness Retreat',
  'Event / Banquet',
]

export const OTHER_INTEREST = 'Other'

function withOther(list: string[]): string[] {
  const withoutOther = list.filter((t) => t.trim().toLowerCase() !== OTHER_INTEREST.toLowerCase())
  return [...withoutOther, OTHER_INTEREST]
}

/**
 * Room & package choices for pickers, read from `/api/settings/rooms-packages`
 * (active rows). Falls back to defaults if the lookup fails.
 */
export function useRoomsPackages(enabled: boolean): string[] {
  const [items, setItems] = useState<string[]>(() => withOther(DEFAULT_ROOMS_PACKAGES))

  useEffect(() => {
    if (!enabled) return
    let cancelled = false
    fetch('/api/settings/rooms-packages')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled) return
        const names: string[] = Array.isArray(data?.items)
          ? data.items.map((i: any) => String(i.name)).filter(Boolean)
          : []
        if (names.length > 0) setItems(withOther(names))
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [enabled])

  return items
}

/** Backwards-compatible alias. */
export const useClinicTreatments = useRoomsPackages
