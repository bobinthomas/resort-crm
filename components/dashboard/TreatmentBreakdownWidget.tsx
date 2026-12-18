'use client'

import { Sparkles, FileText } from 'lucide-react'

interface TreatmentBreakdownWidgetProps {
  items?: Array<{ treatment: string; count: number }>
}

const TREATMENT_COLORS = [
  'bg-sky-500 text-white',
  'bg-purple-500 text-white',
  'bg-emerald-500 text-white',
  'bg-amber-500 text-white',
  'bg-rose-500 text-white',
  'bg-indigo-500 text-white',
]

export function TreatmentBreakdownWidget({ items = [] }: TreatmentBreakdownWidgetProps) {
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-3">
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-500" />
          Interest Breakdown
        </h3>
        <p className="text-xs text-gray-400 py-6 text-center">No room or package interest data yet.</p>
      </div>
    )
  }

  const total = items.reduce((acc, curr) => acc + curr.count, 0)

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-5 shadow-xs space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-purple-500" />
          Interest Breakdown
        </h3>
        <span className="text-xs font-semibold text-gray-400">{total} enquiries</span>
      </div>

      <div className="space-y-3">
        {items.map((item, idx) => {
          const pct = total > 0 ? Math.round((item.count / total) * 100) : 0
          const color = TREATMENT_COLORS[idx % TREATMENT_COLORS.length]
          return (
            <div key={item.treatment} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-gray-800 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-gray-400" />
                  {item.treatment}
                </span>
                <span className="font-bold text-gray-700">
                  {item.count} <span className="text-[11px] font-normal text-gray-400">({pct}%)</span>
                </span>
              </div>

              {/* Progress Bar */}
              <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${color.split(' ')[0]}`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
