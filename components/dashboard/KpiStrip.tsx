'use client'

import { KpiCard } from '@/components/dashboard/KpiCard'
import type { LucideIcon } from 'lucide-react'

interface StatItem {
  icon: LucideIcon
  label: string
  value: number | null
  delta: number
  tint: string
  color: string
  sparklineData: number[]
  reverseDelta?: boolean
  isRate?: boolean
}

interface Props {
  items: StatItem[]
  onCardClick: (label: string) => void
  skeleton?: boolean
}

export function KpiStrip({ items, onCardClick, skeleton }: Props) {
  if (skeleton) {
    return (
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="h-[120px] animate-pulse rounded-panel border border-line-2 bg-line-2" />
        ))}
      </div>
    )
  }

  return (
    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5">
      {items.map((item) => (
        <KpiCard
          key={item.label}
          icon={item.icon}
          label={item.label}
          value={item.value}
          delta={item.delta}
          tint={item.tint}
          color={item.color}
          sparklineData={item.sparklineData}
          reverseDelta={item.reverseDelta}
          isRate={item.isRate}
          onClick={() => onCardClick(item.label)}
        />
      ))}
    </div>
  )
}
