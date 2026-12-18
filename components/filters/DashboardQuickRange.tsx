'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarRange } from 'lucide-react'

type RangeKey = 'today' | 'last7' | 'last30' | 'all'

export function DashboardQuickRange() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [range, setRange] = useState<RangeKey>('last7')

  useEffect(() => {
    const r = (searchParams.get('range') as RangeKey | null) ?? 'last7'
    if (r === 'today' || r === 'last7' || r === 'last30' || r === 'all') setRange(r)
  }, [searchParams])

  function apply(next: RangeKey) {
    const p = new URLSearchParams(searchParams.toString())
    if (next === 'all') p.delete('range')
    else p.set('range', next)
    const q = p.toString()
    router.push(q ? `/?${q}` : '/')
  }

  return (
    <div className="flex items-center gap-3 bg-white rounded-xl border border-gray-100 p-4 shadow-sm">
      <div className="flex items-center gap-2 text-gray-500">
        <CalendarRange className="w-4 h-4 shrink-0" />
        <span className="text-xs font-medium uppercase tracking-wide">Date range</span>
      </div>
      <select
        value={range}
        onChange={(e) => apply(e.target.value as RangeKey)}
        className="rounded-lg border border-gray-200 px-2 py-1.5 text-sm text-gray-900"
        aria-label="Dashboard date range"
      >
        <option value="today">Today</option>
        <option value="last7">Last 7 days</option>
        <option value="last30">Last 30 days</option>
        <option value="all">All time</option>
      </select>
    </div>
  )
}

