'use client'

import { useMemo } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { addDaysToDateStr, tenantDateOf } from '@/lib/date-range'

type Props = {
  /** e.g. "/enquiries" — query string is appended here */
  hrefBase: string
}

type PresetParams = { range?: string; from?: string; to?: string }

const PRESETS = {
  // A rolling window, not a calendar day: "Today" means whatever came in over
  // the last 24 hours, so a enquiry from late last night doesn't drop out of view
  // the moment the date rolls over. The server resolves the window at request time.
  today: () => ({ range: 'last24h' }),
  yesterday: () => {
    const d = addDaysToDateStr(tenantDateOf(), -1)
    return { from: d, to: d }
  },
  last_7_days: () => {
    const today = tenantDateOf()
    return { from: addDaysToDateStr(today, -6), to: today }
  },
  this_month: () => {
    const today = tenantDateOf()
    return { from: `${today.slice(0, 8)}01`, to: today }
  },
  all: () => ({}),
} satisfies Record<string, () => PresetParams>

const PARAM_KEYS = ['range', 'from', 'to'] as const

const TABS: { key: keyof typeof PRESETS; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'last_7_days', label: '7 days' },
  { key: 'this_month', label: 'This month' },
  { key: 'all', label: 'All' },
]

export function QuickDateFilter({ hrefBase }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const range = searchParams.get('range') ?? ''
  const from = searchParams.get('from') ?? ''
  const to = searchParams.get('to') ?? ''

  const activeKey = useMemo(() => {
    const current: Record<(typeof PARAM_KEYS)[number], string> = { range, from, to }
    const match = TABS.find((tab) => {
      const p: PresetParams = PRESETS[tab.key]()
      return PARAM_KEYS.every((k) => (p[k] ?? '') === current[k])
    })
    return match?.key ?? null
  }, [range, from, to])

  function select(key: keyof typeof PRESETS) {
    const p: PresetParams = PRESETS[key]()
    const params = new URLSearchParams(searchParams.toString())
    for (const k of PARAM_KEYS) {
      const v = p[k]
      if (v) params.set(k, v)
      else params.delete(k)
    }
    const q = params.toString()
    router.push(q ? `${hrefBase}?${q}` : hrefBase)
  }

  return (
    <div
      role="group"
      aria-label="Date range"
      className="flex w-full gap-0.5 rounded-[10px] bg-[#F1F3F6] p-[3px] sm:w-auto"
    >
      {TABS.map((tab) => (
        <button
          key={tab.key}
          type="button"
          aria-pressed={activeKey === tab.key}
          onClick={() => select(tab.key)}
          className={`h-9 flex-1 whitespace-nowrap rounded-lg px-1 text-[13px] transition-colors sm:flex-none sm:px-3.5 sm:text-sm ${
            activeKey === tab.key
              ? 'bg-white font-semibold text-[#16191F] shadow-[0_1px_2px_rgba(16,24,40,0.08)]'
              : 'text-[#3D4450] hover:text-[#16191F]'
          }`}
        >
          {tab.label}
        </button>
      ))}
    </div>
  )
}
