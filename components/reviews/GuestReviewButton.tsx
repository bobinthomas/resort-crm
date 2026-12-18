'use client'

import { useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, Star } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useReviewRequests } from '@/hooks/useReviewRequests'
import { canCancelAsk, canUndoNudge, currentRequestFor, shortReviewDate, type ReviewRequestView } from '@/lib/review-requests'
import { markReviewed, runReviewAction } from '@/lib/review-client'
import { AskReviewDialog, type AskGuest } from './AskReviewDialog'

type MenuItem = { label: string; run: () => void }

function labelFor(r: ReviewRequestView | null): string {
  if (!r) return 'Request review'
  switch (r.state) {
    case 'waiting':
      return r.first_opened_at ? `Opened link ${shortReviewDate(r.first_opened_at)}` : `Asked ${shortReviewDate(r.asked_at)}`
    case 'nudged':
      return r.first_opened_at ? `Opened link ${shortReviewDate(r.first_opened_at)}` : `Nudged ${shortReviewDate(r.nudged_at)}`
    case 'nudge_due':
      return 'Nudge due'
    case 'reviewed':
      return `Reviewed ${shortReviewDate(r.reviewed_at)}`
    case 'no_review':
      return 'No review, closed'
    default:
      return 'Request review'
  }
}

/** The review button on a guest's profile: shows the request's state, with a small menu. */
export function GuestReviewButton({ guest }: { guest: AskGuest }) {
  const { settings, byGuest } = useReviewRequests([guest.id])
  const [open, setOpen] = useState(false)
  const current = currentRequestFor(byGuest.get(guest.id) ?? [])

  if (!settings?.enabled) return null

  const items: MenuItem[] = []
  if (current) {
    const clinicName = settings.tenantName
    const mark = { label: 'Mark reviewed', run: () => void markReviewed(current.id) }
    if (current.state === 'reviewed') {
      items.push({ label: 'Unmark reviewed', run: () => void runReviewAction(current.id, 'unmark_reviewed', 'Review unmarked') })
    } else if (current.state === 'nudge_due') {
      items.push(mark, { label: 'Skip', run: () => void runReviewAction(current.id, 'skip', 'Closed with no review') })
    } else {
      items.push(mark)
      if (canCancelAsk(current)) items.push({ label: 'Undo ask', run: () => void runReviewAction(current.id, 'cancel', 'Request cancelled') })
      if (current.state === 'nudged' && canUndoNudge(current))
        items.push({ label: 'Undo nudge', run: () => void runReviewAction(current.id, 'undo_nudge', 'Nudge undone') })
    }
  }

  const clickable = current?.state !== 'reviewed'
  const tone =
    current?.state === 'reviewed'
      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
      : current?.state === 'nudge_due'
        ? 'border-orange-200 bg-orange-50 text-orange-800 hover:bg-orange-100'
        : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'

  return (
    <>
      <div className={cn('inline-flex items-stretch overflow-hidden rounded-lg border text-xs font-semibold', tone)}>
        <button
          type="button"
          disabled={!clickable}
          onClick={() => setOpen(true)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 disabled:cursor-default"
        >
          <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
          {labelFor(current)}
        </button>
        {items.length > 0 ? (
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button type="button" className="border-l border-current/20 px-1.5" aria-label="Review request options">
                <ChevronDown className="h-3.5 w-3.5" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                sideOffset={4}
                align="end"
                className="z-[70] min-w-[160px] rounded-control border border-line bg-white p-1 shadow-lg"
              >
                {items.map((item) => (
                  <DropdownMenu.Item
                    key={item.label}
                    onSelect={item.run}
                    className="cursor-pointer rounded-[6px] px-3 py-1.5 text-sm text-ink outline-none hover:bg-line-2 focus:bg-line-2"
                  >
                    {item.label}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        ) : null}
      </div>
      {open ? (
        <AskReviewDialog
          guest={guest}
          nudgeRequest={current?.state === 'nudge_due' ? current : null}
          onClose={() => setOpen(false)}
        />
      ) : null}
    </>
  )
}
