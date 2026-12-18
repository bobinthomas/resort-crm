'use client'

import { useEffect, useRef, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { LEAD_STATUS_LABELS, hasPhone } from '@/lib/utils'
import type { Enquiry, EnquiryStatus } from '@/types'

export type EnquiryRowActions = {
  onCall: (enquiry: Enquiry) => void
  onLogTouch: (enquiry: Enquiry) => void
  onBook: (enquiry: Enquiry) => void
  onAiDraft: (enquiry: Enquiry) => void
  onChangeStatus: (enquiry: Enquiry, status: EnquiryStatus) => void
  onMarkLost: (enquiry: Enquiry) => void
  onEdit: (enquiry: Enquiry) => void
  onDelete: (enquiry: Enquiry) => void
}

const itemClass =
  'flex h-11 w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 text-left text-sm text-[#16191F] outline-none data-[highlighted]:bg-[#F1F5FA] data-[state=open]:bg-[#F1F5FA]'

function Icon({ children }: { children: React.ReactNode }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {children}
    </svg>
  )
}

/** ⋯ menu on a Enquiries list row — everything except WhatsApp, which has its own button. */
export function EnquiryRowMenu({ enquiry, actions }: { enquiry: Enquiry; actions: EnquiryRowActions }) {
  // "Change status" swaps this menu's items for the status list rather than
  // opening a flyout: there's rarely room beside a right-aligned menu, and a
  // flyout that flips left closes as the pointer crosses the other items.
  const [view, setView] = useState<'main' | 'status'>('main')
  const contentRef = useRef<HTMLDivElement>(null)

  // Swapping the items unmounts the one that had focus; hand focus back to the
  // menu so arrow keys keep working.
  useEffect(() => {
    contentRef.current?.focus()
  }, [view])

  return (
    <DropdownMenu.Root modal={false} onOpenChange={(open) => open && setView('main')}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          aria-label={`More actions for ${enquiry.guest_name || 'unnamed enquiry'}`}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] border border-[#E4E7EC] bg-white text-[#3D4450] hover:bg-[#FAFBFC] data-[state=open]:border-[#B9C6D6] data-[state=open]:bg-[#EEF2F7] data-[state=open]:text-[#16191F]"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          ref={contentRef}
          align="end"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 flex w-[260px] flex-col rounded-xl border border-[#E4E7EC] bg-white p-1.5 shadow-[0_12px_32px_rgba(16,24,40,0.14)]"
        >
          {view === 'main' ? (
            <>
              {hasPhone(enquiry.phone) && (
                <DropdownMenu.Item asChild onSelect={() => actions.onCall(enquiry)}>
                  <a href={`tel:${enquiry.phone}`} className={itemClass}>
                    <Icon>
                      <path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z" />
                    </Icon>
                    Call
                  </a>
                </DropdownMenu.Item>
              )}
              <DropdownMenu.Item className={itemClass} onSelect={() => actions.onLogTouch(enquiry)}>
                <Icon>
                  <path d="M12 20h9" />
                  <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" />
                </Icon>
                Log a touch manually
              </DropdownMenu.Item>
              {enquiry.status !== 'converted' && (
                <DropdownMenu.Item className={itemClass} onSelect={() => actions.onBook(enquiry)}>
                  <Icon>
                    <rect x="3" y="4" width="18" height="18" rx="2" />
                    <path d="M16 2v4M8 2v4M3 10h18" />
                  </Icon>
                  Book stay
                </DropdownMenu.Item>
              )}
              {enquiry.status !== 'converted' && hasPhone(enquiry.phone) && (
                <DropdownMenu.Item className={itemClass} onSelect={() => actions.onAiDraft(enquiry)}>
                  <Icon>
                    <path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M6 18l2.5-2.5M15.5 8.5 18 6" />
                  </Icon>
                  Draft reply with AI
                </DropdownMenu.Item>
              )}

              <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-[#EEF0F3]" />

              <DropdownMenu.Item
                className={`${itemClass} justify-between`}
                onSelect={(e) => {
                  e.preventDefault()
                  setView('status')
                }}
              >
                Change status
                <ChevronRight className="h-4 w-4 text-[#5A6270]" aria-hidden />
              </DropdownMenu.Item>

              {enquiry.status !== 'lost' && (
                <DropdownMenu.Item
                  className={`${itemClass} text-[#B42318] data-[highlighted]:bg-[#FEF6F5]`}
                  onSelect={() => actions.onMarkLost(enquiry)}
                >
                  Mark as lost
                </DropdownMenu.Item>
              )}

              <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-[#EEF0F3]" />

              <DropdownMenu.Item className={itemClass} onSelect={() => actions.onEdit(enquiry)}>
                <Icon>
                  <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                  <path d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" />
                </Icon>
                Edit enquiry
              </DropdownMenu.Item>
              <DropdownMenu.Item
                className={`${itemClass} text-[#B42318] data-[highlighted]:bg-[#FEF6F5]`}
                onSelect={() => actions.onDelete(enquiry)}
              >
                <Icon>
                  <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6M10 11v6M14 11v6" />
                </Icon>
                Delete enquiry
              </DropdownMenu.Item>
            </>
          ) : (
            <>
              <DropdownMenu.Item
                className={`${itemClass} gap-1.5 text-[#5A6270]`}
                onSelect={(e) => {
                  e.preventDefault()
                  setView('main')
                }}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden />
                Change status
              </DropdownMenu.Item>
              <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-[#EEF0F3]" />
              <DropdownMenu.RadioGroup
                value={enquiry.status}
                onValueChange={(value) => actions.onChangeStatus(enquiry, value as EnquiryStatus)}
              >
                {(Object.keys(LEAD_STATUS_LABELS) as EnquiryStatus[]).map((status) => (
                  <DropdownMenu.RadioItem
                    key={status}
                    value={status}
                    className={`${itemClass} h-10 justify-between`}
                  >
                    {LEAD_STATUS_LABELS[status]}
                    <DropdownMenu.ItemIndicator>
                      <Check className="h-4 w-4 text-[#0B66C3]" aria-hidden />
                    </DropdownMenu.ItemIndicator>
                  </DropdownMenu.RadioItem>
                ))}
              </DropdownMenu.RadioGroup>
            </>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
