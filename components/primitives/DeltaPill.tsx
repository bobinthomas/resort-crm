'use client'

import { ArrowUpRight, ArrowDownRight } from 'lucide-react'

interface DeltaPillProps {
  delta: number
  reversed?: boolean
  /** `points` = percentage-point change (e.g. +4.2pp); default is % of relative change */
  variant?: 'percent' | 'points'
}

export function DeltaPill({ delta, reversed, variant = 'percent' }: DeltaPillProps) {
  const positive = reversed ? delta <= 0 : delta >= 0
  const isZero = delta === 0
  const label =
    variant === 'points'
      ? `${delta > 0 ? '+' : ''}${(delta * 100).toFixed(1).replace(/\.0$/, '')}pp`
      : `${delta > 0 ? '+' : ''}${Math.round(delta * 100)}%`

  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded-[4px] px-1.5 py-0.5 text-[11px] font-semibold ${
        isZero
          ? 'bg-line-2 text-ink-2'
          : positive
            ? 'bg-green-tint text-green'
            : 'bg-red-tint text-red'
      }`}
    >
      {!isZero ? (
        positive ? (
          <ArrowUpRight className="h-3 w-3 shrink-0" aria-hidden />
        ) : (
          <ArrowDownRight className="h-3 w-3 shrink-0" aria-hidden />
        )
      ) : null}
      {label}
    </span>
  )
}
