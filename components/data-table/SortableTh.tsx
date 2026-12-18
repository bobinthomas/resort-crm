'use client'

import { ChevronDown, ChevronUp, ChevronsUpDown } from 'lucide-react'
import type { SortDir } from '@/hooks/useFrozenSort'

export function SortableTh({
  active,
  dir,
  onClick,
  children,
  className,
}: {
  active: boolean
  dir: SortDir
  onClick: () => void
  children: React.ReactNode
  className?: string
}) {
  return (
    <th className={className ?? 'px-5 py-3 text-left'}>
      <button type="button" onClick={onClick} className="inline-flex items-center gap-1 hover:text-gray-700">
        {children}
        {active ? (
          dir === 'asc' ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )
        ) : (
          <ChevronsUpDown className="h-3.5 w-3.5 text-gray-300" />
        )}
      </button>
    </th>
  )
}
