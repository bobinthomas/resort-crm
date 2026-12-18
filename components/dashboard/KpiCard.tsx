'use client'

import { type LucideIcon } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Sparkline } from '@/components/primitives/Sparkline'
import { DeltaPill } from '@/components/primitives/DeltaPill'
import { compactNumber } from '@/lib/formatters'

interface Props {
  icon: LucideIcon
  label: string
  value: number | null
  delta: number
  tint: string
  color: string
  sparklineData?: number[]
  reverseDelta?: boolean
  onClick?: () => void
  /** When true, animate numeric value as a decimal (e.g. conversion rate) */
  isRate?: boolean
}

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3)
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  delta,
  tint,
  color,
  sparklineData,
  reverseDelta,
  onClick,
  isRate,
}: Props) {
  const [display, setDisplay] = useState(value ?? 0)
  const startRef = useRef<number | null>(value)

  useEffect(() => {
    if (value == null) {
      startRef.current = null
      return
    }

    const start = startRef.current ?? value
    const end = value
    const startTime = performance.now()
    let frame = 0

    const step = (timestamp: number) => {
      const elapsed = Math.min(600, timestamp - startTime)
      const t = easeOutCubic(elapsed / 600)
      const next = isRate ? start + (end - start) * t : Math.round(start + (end - start) * t)
      setDisplay(next)
      if (elapsed < 600) {
        frame = requestAnimationFrame(step)
      } else {
        startRef.current = end
      }
    }

    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value, isRate])

  const displayValue =
    value == null
      ? '—'
      : isRate
        ? `${(display * 100).toFixed(1).replace(/\.0$/, '')}%`
        : compactNumber(Math.round(display))

  const deltaPctLabel = `${Math.round(Math.abs(delta) * 100)}%`
  const ariaLabel =
    value == null
      ? `${label}: awaiting data`
      : `${label}: ${displayValue}, ${delta >= 0 ? 'up' : 'down'} ${deltaPctLabel} this period`

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="group w-full cursor-pointer rounded-panel border border-line bg-white px-3.5 py-3 sm:px-4 sm:py-3.5 text-left transition-shadow hover:shadow-[0_1px_2px_rgba(15,23,42,0.04),0_4px_12px_rgba(15,23,42,0.04)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2"
    >
      <div className="flex items-start justify-between gap-1.5">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-[7px]"
            style={{ backgroundColor: tint }}
          >
            <Icon className="h-[13px] w-[13px]" style={{ color }} aria-hidden />
          </div>
          <p className="truncate text-[12px] sm:text-[12.5px] font-medium text-ink-2">{label}</p>
        </div>
        <DeltaPill delta={delta} reversed={reverseDelta} />
      </div>
      <div className="mt-3.5 flex items-end justify-between gap-2">
        <div className="min-w-0">
          {value == null ? (
            <>
              <p className="text-2xl sm:text-[26px] lg:text-[28px] font-bold tracking-[-0.7px] text-ink-3">—</p>
              <p className="mt-0.5 text-xs text-ink-3">Awaiting data</p>
            </>
          ) : (
            <p className="text-2xl sm:text-[26px] lg:text-[28px] font-bold tracking-[-0.7px] text-ink">{displayValue}</p>
          )}
        </div>
        <div className="shrink-0">
          {value != null && sparklineData?.length ? (
            <Sparkline data={sparklineData} color={color} />
          ) : null}
        </div>
      </div>
    </button>
  )
}
