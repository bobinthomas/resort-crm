'use client'

import { useEffect, useMemo } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { REVIEWS_CHANGED_EVENT } from '@/lib/review-client'
import type { ReviewClientSettings, ReviewRequestView } from '@/lib/review-requests'

type Payload = { settings: ReviewClientSettings; requests: ReviewRequestView[] }

/** Review settings plus the requests of these guests (newest first). Refetches after any review change. */
export function useReviewRequests(guestIds: string[], enabled = true) {
  const key = useMemo(() => Array.from(new Set(guestIds.filter(Boolean))).sort().join(','), [guestIds])
  const client = useQueryClient()

  useEffect(() => {
    const onChange = () => void client.invalidateQueries({ queryKey: ['review-requests'] })
    window.addEventListener(REVIEWS_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, onChange)
  }, [client])

  const query = useQuery<Payload>({
    queryKey: ['review-requests', key],
    enabled,
    queryFn: async () => {
      const res = await fetch(`/api/review-requests?guestIds=${encodeURIComponent(key)}`)
      if (!res.ok) throw new Error('Could not load review requests')
      return res.json()
    },
  })

  const byGuest = useMemo(() => {
    const map = new Map<string, ReviewRequestView[]>()
    for (const r of query.data?.requests ?? []) {
      const list = map.get(r.guest_id) ?? []
      list.push(r)
      map.set(r.guest_id, list)
    }
    return map
  }, [query.data])

  return { settings: query.data?.settings ?? null, requests: query.data?.requests ?? [], byGuest, isLoading: query.isLoading }
}

/** Sidebar badge: requests due a nudge. Refetched on navigation, never more than once a minute. */
export function useReviewBadge(pathname: string | null, enabled: boolean) {
  const client = useQueryClient()
  useEffect(() => {
    const onChange = () => void client.invalidateQueries({ queryKey: ['review-badge'] })
    window.addEventListener(REVIEWS_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, onChange)
  }, [client])

  const query = useQuery<{ enabled: boolean; nudgeDue: number }>({
    queryKey: ['review-badge'],
    enabled,
    staleTime: 60_000,
    queryFn: async () => {
      const res = await fetch('/api/review-requests?count=1')
      if (!res.ok) return { enabled: false, nudgeDue: 0 }
      return res.json()
    },
  })

  // A page navigation refetches when the last count is over a minute old.
  useEffect(() => {
    if (enabled) void client.refetchQueries({ queryKey: ['review-badge'], stale: true })
  }, [pathname, enabled, client])

  return query.data?.nudgeDue ?? 0
}
