'use client'

import { cn } from '@/lib/utils'
import type { TriageKey } from '@/lib/enquiry-next-step'

const CARDS: { key: TriageKey; label: string; labelClass: string; activeClass: string }[] = [
  {
    key: 'overdue',
    label: 'Overdue',
    labelClass: 'text-[#B42318]',
    activeClass: 'border-[#B42318] bg-[#FEF6F5] ring-1 ring-[#B42318]',
  },
  {
    key: 'due_today',
    label: 'Follow-up due today',
    labelClass: 'text-[#8A5300]',
    activeClass: 'border-[#8A5300] bg-[#FFF9EF] ring-1 ring-[#8A5300]',
  },
  {
    key: 'new',
    label: 'New, not contacted',
    labelClass: 'text-[#0B5CAD]',
    activeClass: 'border-[#0B5CAD] bg-[#F3F8FD] ring-1 ring-[#0B5CAD]',
  },
  {
    key: 'converted',
    label: 'Converted',
    labelClass: 'text-[#5A6270]',
    activeClass: 'border-[#5A6270] bg-[#F7F8FA] ring-1 ring-[#5A6270]',
  },
]

/** The four counts at the top of Enquiries. Each one filters the list to its enquiries; click again to clear. */
export function EnquiryTriageCards({
  counts,
  active,
  onSelect,
}: {
  counts: Record<TriageKey, number>
  active: TriageKey | null
  onSelect: (key: TriageKey | null) => void
}) {
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
      {CARDS.map((card) => {
        const isActive = active === card.key
        return (
          <button
            key={card.key}
            type="button"
            aria-pressed={isActive}
            onClick={() => onSelect(isActive ? null : card.key)}
            className={cn(
              'flex flex-col items-start gap-1.5 rounded-xl border bg-white px-4 py-3.5 text-left transition-colors sm:px-5 sm:py-4',
              isActive
                ? card.activeClass
                : card.key === 'overdue' && counts.overdue > 0
                  ? 'border-[#F3C7C3] hover:bg-[#FEF6F5]'
                  : 'border-[#E4E7EC] hover:bg-[#FAFBFC]'
            )}
          >
            <span className={cn('text-[13px] font-medium', card.labelClass)}>{card.label}</span>
            <span className="text-2xl font-semibold text-[#16191F] sm:text-[28px] sm:leading-9">{counts[card.key]}</span>
          </button>
        )
      })}
    </div>
  )
}
