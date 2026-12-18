'use client'

import { Download } from 'lucide-react'
import type { SourceMetric } from '@/types'

type Props = {
  rangeLabel: string
  metrics: SourceMetric[]
}

export function GrowthDashboardCsvExport({ rangeLabel, metrics }: Props) {
  function download() {
    const header = ['Source', 'Calls', 'Conversions', 'Conversion Rate %']
    const rows = metrics.map((m) => [
      m.source,
      String(m.calls),
      String(m.conversions),
      String(m.conversion_rate),
    ])
    const csv = [header.join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `growth-dashboard-${slugify(rangeLabel)}-${todaySlug()}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <button
      type="button"
      onClick={download}
      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm font-medium text-gray-700 shadow-sm hover:bg-gray-50"
    >
      <Download className="h-4 w-4 shrink-0" />
      Export CSV
    </button>
  )
}

function escapeCsv(s: string) {
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

function slugify(s: string) {
  return s.toLowerCase().replace(/\s+/g, '-').replace(/[^a-z0-9-]/g, '')
}

function todaySlug() {
  return new Date().toISOString().slice(0, 10)
}
