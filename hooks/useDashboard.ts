'use client'

import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo } from 'react'
import { fetchDashboard, type CustomRange } from '@/lib/api'
import type { DashboardResponse } from '@/types'

function mergeRealtimePatch(current: DashboardResponse, patch: RealtimePatch): DashboardResponse {
  const next = structuredClone(current)
  const keys = ['totalEnquiries', 'converted', 'conversionRate', 'stays', 'cancelledStays'] as const

  for (const key of keys) {
    const d = patch.kpis?.[key]
    if (!d) continue
    const k = next.kpis[key]
    if (d.valueDelta != null && k.value != null) {
      k.value = key === 'conversionRate' ? Math.max(0, Math.min(1, k.value + d.valueDelta)) : Math.max(0, k.value + d.valueDelta)
    }
    if (k.series?.length) {
      if (d.seriesPoint != null) {
        k.series = [...k.series.slice(1), d.seriesPoint]
      } else if (d.valueDelta != null && k.value != null) {
        k.series = [...k.series.slice(1), k.value]
      }
    }
  }

  return next
}

type RealtimePatch = {
  kpis?: Partial<
    Record<
      keyof DashboardResponse['kpis'],
      { valueDelta?: number; seriesPoint?: number }
    >
  >
}

export function useDashboard(
  range: string,
  source: string,
  demo?: string | null,
  custom?: CustomRange | null
) {
  const queryClient = useQueryClient()
  const customFrom = custom?.from ?? ''
  const customTo = custom?.to ?? ''

  const query = useQuery({
    queryKey: ['dashboard', range, source, demo ?? '', customFrom, customTo],
    queryFn: () => fetchDashboard(range, source, demo, custom),
  })

  useEffect(() => {
    const url = `/api/realtime/dashboard?range=${encodeURIComponent(range)}&source=${encodeURIComponent(source)}`
    const sourceEvent = new EventSource(url)

    sourceEvent.onmessage = (event) => {
      try {
        const patch = JSON.parse(event.data) as RealtimePatch
        queryClient.setQueryData<DashboardResponse>(['dashboard', range, source, demo ?? '', customFrom, customTo], (old) => {
          if (!old) return old
          return mergeRealtimePatch(old, patch)
        })
      } catch {
        // ignore malformed events
      }
    }

    sourceEvent.onerror = () => {
      sourceEvent.close()
    }

    return () => {
      sourceEvent.close()
    }
  }, [queryClient, range, source, demo, customFrom, customTo])

  const isEmpty = useMemo(() => {
    const v = query.data?.kpis.totalEnquiries.value
    return v === 0
  }, [query.data])

  return {
    data: query.data ?? null,
    status: query.status,
    isFetching: query.isFetching,
    isLoading: query.isLoading,
    error: query.error instanceof Error ? query.error.message : query.error ? String(query.error) : null,
    isEmpty,
  }
}
