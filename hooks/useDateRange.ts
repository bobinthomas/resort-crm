'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useMemo } from 'react'
import { format, parseISO } from 'date-fns'
import { addDaysToDateStr, tenantDateOf, isYyyyMmDd } from '@/lib/date-range'
import type { CustomRange } from '@/lib/api'

export const RANGE_OPTIONS = {
  today: 'Today',
  '7d': 'Last 7 days',
  '30d': 'Last 30 days',
  '90d': 'Last 90 days',
  custom: 'Custom…',
} as const

export type RangeKey = keyof typeof RANGE_OPTIONS

/** Days before today each preset starts on — used to prefill the custom picker. */
const PRESET_SPAN_DAYS: Record<Exclude<RangeKey, 'custom'>, number> = {
  today: 0,
  '7d': 6,
  '30d': 29,
  '90d': 89,
}

function presetAsCustom(range: Exclude<RangeKey, 'custom'>): CustomRange {
  const today = tenantDateOf()
  return { from: addDaysToDateStr(today, -PRESET_SPAN_DAYS[range]), to: today }
}

function customLabel({ from, to }: CustomRange): string {
  const thisYear = new Date().getFullYear()
  const fmt = (d: string) => {
    const date = parseISO(d)
    return format(date, date.getFullYear() === thisYear ? 'd MMM' : 'd MMM yyyy')
  }
  return from === to ? fmt(from) : `${fmt(from)} – ${fmt(to)}`
}

export function useDateRange() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const range = useMemo((): RangeKey => {
    const param = searchParams.get('range')
    if (param === 'today' || param === '30d' || param === '90d' || param === 'custom') {
      return param
    }
    return '7d'
  }, [searchParams])

  const fromParam = searchParams.get('from') ?? undefined
  const toParam = searchParams.get('to') ?? undefined

  const custom = useMemo((): CustomRange | null => {
    if (range !== 'custom') return null
    if (!isYyyyMmDd(fromParam) || !isYyyyMmDd(toParam)) return presetAsCustom('7d')
    return fromParam <= toParam ? { from: fromParam, to: toParam } : { from: toParam, to: fromParam }
  }, [range, fromParam, toParam])

  const label = custom ? customLabel(custom) : RANGE_OPTIONS[range]

  const push = (params: URLSearchParams) => {
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  const setRange = (next: string) => {
    const normalized: RangeKey =
      next === 'today' || next === '30d' || next === '90d' || next === 'custom' ? next : '7d'
    const params = new URLSearchParams(searchParams.toString())
    params.delete('from')
    params.delete('to')
    if (normalized === 'custom') {
      // Start the picker on the window already in view, so the numbers don't
      // change until a date is actually picked.
      const start = range === 'custom' ? presetAsCustom('7d') : presetAsCustom(range)
      params.set('range', 'custom')
      params.set('from', start.from)
      params.set('to', start.to)
    } else if (normalized === '7d') {
      params.delete('range')
    } else {
      params.set('range', normalized)
    }
    push(params)
  }

  const setCustomRange = (from: string, to: string) => {
    const [start, end] = from <= to ? [from, to] : [to, from]
    const params = new URLSearchParams(searchParams.toString())
    params.set('range', 'custom')
    params.set('from', start)
    params.set('to', end)
    push(params)
  }

  return { range, label, custom, setRange, setCustomRange, options: RANGE_OPTIONS }
}
