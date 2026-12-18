'use client'

import Link from 'next/link'
import { useEffect, useMemo, useState } from 'react'
import { PanelHeader } from '@/components/primitives/PanelHeader'
import { DeltaPill } from '@/components/primitives/DeltaPill'
import type { DashboardFunnelStep } from '@/types'

const ramp = ['#1f6feb', '#3b82f6', '#6366f1', '#7c3aed', '#a855f7']

interface Props {
  items: DashboardFunnelStep[]
  /** Funnel trend in percentage points (e.g. 0.042 → +4.2pp) */
  deltaPoints: number
}

function stageSlug(stage: string) {
  return encodeURIComponent(stage.toLowerCase().replace(/\s+/g, '-'))
}

export function Funnel({ items, deltaPoints }: Props) {
  const [mounted, setMounted] = useState(false)
  const mountKey = useMemo(() => items.map((i) => `${i.stage}-${i.value}`).join('|'), [items])

  useEffect(() => {
    setMounted(false)
    const t = window.requestAnimationFrame(() => setMounted(true))
    return () => window.cancelAnimationFrame(t)
  }, [mountKey])

  return (
    <div className="rounded-panel border border-line-2 bg-white p-4 sm:p-5">
      <PanelHeader
        title="Conversion Funnel"
        subtitle="Track the path from first contact to returning guest"
        actions={<DeltaPill delta={deltaPoints} variant="points" />}
      />
      <div className="mt-6 flex flex-col gap-1.5">
        {items.map((item, index) => {
          const width = mounted ? `${Math.round(item.pct * 100)}%` : '0%'
          const prev = index > 0 ? items[index - 1].value : item.value
          const drop = index > 0 ? prev - item.value : 0
          const dropText = index > 0 ? `${drop} drop-off from previous step` : 'Baseline for funnel'

          return (
            <div
              key={item.stage}
              tabIndex={0}
              className="group relative rounded-[7px] outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-white"
            >
              <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-ink-2">{item.stage}</p>
                <div className="flex items-baseline gap-2 text-right">
                  <span className="text-[13px] font-bold text-ink">{item.value}</span>
                  <span className="text-[11px] text-ink-3">{Math.round(item.pct * 100)}%</span>
                </div>
              </div>
              <div className="mt-2 h-[18px] overflow-hidden rounded bg-[#f1f3f6]">
                <div
                  className="h-full rounded transition-[width] duration-300 ease-out"
                  style={{ width, backgroundColor: ramp[index] || ramp[0] }}
                />
              </div>
              <div className="absolute right-0 top-0 z-10 hidden w-[min(100%,220px)] rounded-lg border border-line-2 bg-white p-3 text-left shadow-lg group-hover:block group-focus-within:block">
                <p className="text-xs font-semibold text-ink">{item.stage}</p>
                <p className="mt-1 text-xs text-ink-2">{item.value} enquiries in this stage</p>
                <p className="mt-1 text-xs text-ink-2">{dropText}</p>
                <Link
                  href={`/enquiries?stage=${stageSlug(item.stage)}`}
                  className="mt-2 inline-flex text-xs font-semibold text-brand-deep underline-offset-2 hover:underline"
                >
                  View enquiries at this stage
                </Link>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
