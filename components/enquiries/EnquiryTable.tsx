'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useQuickReplyTemplates } from '@/hooks/useQuickReplyTemplates'
import { QuickDateFilter } from '@/components/filters/QuickDateFilter'
import {
  GROUP_LABELS,
  GROUP_ORDER,
  groupEnquiries,
  matchesTriage,
  triageCounts,
  type EnquiryGroup,
  type TouchOutcome,
  type TriageKey,
} from '@/lib/enquiry-next-step'
import { logLeadTouch, updateLeadStatus, type TouchChannel } from '@/lib/enquiry-actions'
import { EnquiryTriageCards } from './EnquiryTriageCards'
import {
  EMPTY_FILTERS,
  EnquiryFilterChips,
  EnquiryFiltersButton,
  NO_PACKAGE,
  activeFilterCount,
  type EnquiryFilterState,
} from './EnquiryFilters'
import { LEAD_GRID_COLUMNS, EnquiryRow } from './EnquiryRow'
import type { EnquiryRowActions } from './EnquiryRowMenu'
import { TouchOutcomePrompt } from './TouchOutcomePrompt'
import { EnquiryDrawer } from './EnquiryDrawer'
import { ConvertEnquiryModal } from './ConvertEnquiryModal'
import { AiWhatsAppSuggest } from './AiWhatsAppSuggest'
import { MarkLostModal } from './MarkLostModal'
import { EditEnquiryModal } from './EditEnquiryModal'
import { DeleteEnquiryModal } from './DeleteEnquiryModal'
import type { Enquiry, EnquiryStatus } from '@/types'

const GROUP_HEADER: Record<EnquiryGroup, string> = {
  overdue: 'bg-[#FEF6F5] border-[#F3E1DF] text-[#B42318] [&_.count]:text-[#8C3A31]',
  due_today: 'bg-[#FFF9EF] border-[#F2E6CF] text-[#8A5300] [&_.count]:text-[#7A5A22]',
  new: 'bg-[#F3F8FD] border-[#DDE8F4] text-[#0B5CAD] [&_.count]:text-[#3A6A99]',
  upcoming: 'bg-[#F7F8FA] border-[#EEF0F3] text-[#3D4450] [&_.count]:text-[#5A6270]',
  closed: 'bg-[#F7F8FA] border-[#EEF0F3] text-[#3D4450] [&_.count]:text-[#5A6270]',
}

/** Rows shown before "Show N more". The work lists (overdue, due today) always show in full. */
const GROUP_PAGE: Record<EnquiryGroup, number> = {
  overdue: Infinity,
  due_today: Infinity,
  new: 10,
  upcoming: 10,
  closed: 10,
}

const MORE_NOUN: Record<EnquiryGroup, string> = {
  overdue: 'overdue enquiries',
  due_today: 'due enquiries',
  new: 'new enquiries',
  upcoming: 'upcoming enquiries',
  closed: 'closed enquiries',
}

const TRIAGE_LABELS: Record<TriageKey, string> = {
  overdue: 'Overdue',
  due_today: 'Follow-up due today',
  new: 'New, not contacted',
  converted: 'Converted',
}

type ModalState =
  | { kind: 'book' | 'ai' | 'lost' | 'edit' | 'delete'; enquiry: Enquiry }
  | null
type PromptState = { enquiry: Enquiry; channel: TouchChannel; touchCount: number } | null

export function EnquiryTable({
  enquiries,
  lastOutcomes,
  linkedLead,
  now,
}: {
  enquiries: Enquiry[]
  /** Latest recorded contact outcome per enquiry id. */
  lastOutcomes: Record<string, TouchOutcome>
  /** A enquiry opened from global search that falls outside the date range. */
  linkedLead?: Enquiry | null
  /**
   * When the server loaded this data. Every row measures "15h ago", "overdue"
   * and "today" from it, so the server render and the browser agree (a fresh
   * Date.now() in each made times straddling a minute differ and broke
   * hydration). A refresh brings a new value.
   */
  now: number
}) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { clinicName } = useQuickReplyTemplates()

  const [selectedLead, setSelectedLead] = useState<Enquiry | null>(null)
  const [search, setSearch] = useState('')
  const [filters, setFilters] = useState<EnquiryFilterState>(EMPTY_FILTERS)
  const [triage, setTriage] = useState<TriageKey | null>(null)
  const [closedOpen, setClosedOpen] = useState(false)
  const [expanded, setExpanded] = useState<Set<EnquiryGroup>>(new Set())
  const [modal, setModal] = useState<ModalState>(null)
  const [prompt, setPrompt] = useState<PromptState>(null)
  const [busyLeadId, setBusyLeadId] = useState<string | null>(null)

  // Deep-link from global search (?enquiryId=...): open that enquiry's drawer once, then clean the URL.
  useEffect(() => {
    const enquiryId = searchParams.get('enquiryId')
    if (!enquiryId) return
    const match = enquiries.find((l) => l.id === enquiryId) ?? (linkedLead?.id === enquiryId ? linkedLead : null)
    if (match) setSelectedLead(match)
    const params = new URLSearchParams(searchParams.toString())
    params.delete('enquiryId')
    const q = params.toString()
    router.replace(q ? `/enquiries?${q}` : '/enquiries', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, enquiries])

  const treatments = useMemo(() => {
    const set = new Set<string>()
    let anyMissing = false
    for (const l of enquiries) {
      if (l.room_or_package_interest) set.add(l.room_or_package_interest)
      else anyMissing = true
    }
    const list = Array.from(set).sort((a, b) => a.localeCompare(b))
    return anyMissing ? [...list, NO_PACKAGE] : list
  }, [enquiries])

  // Search and Filters narrow everything, counts included; the count cards then pick a slice.
  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim()
    // Match phones by digits only when the search looks like a number ("98470 02758"),
    // so a name with a digit in it doesn't match every phone containing that digit.
    const phoneDigits = /[a-z]/i.test(q) ? '' : q.replace(/\D/g, '')
    return enquiries.filter((l) => {
      if (
        q &&
        !l.guest_name.toLowerCase().includes(q) &&
        !(phoneDigits.length >= 3 && l.phone.replace(/\D/g, '').includes(phoneDigits)) &&
        !(l.room_or_package_interest || '').toLowerCase().includes(q) &&
        !(l.notes || '').toLowerCase().includes(q)
      ) {
        return false
      }
      if (filters.statuses.length && !filters.statuses.includes(l.status)) return false
      if (filters.sources.length && !filters.sources.includes(l.source)) return false
      if (filters.packages.length && !filters.packages.includes(l.room_or_package_interest || NO_PACKAGE)) return false
      return true
    })
  }, [enquiries, search, filters])

  const counts = useMemo(() => triageCounts(filtered, now), [filtered, now])
  const visible = useMemo(
    () => (triage ? filtered.filter((l) => matchesTriage(l, triage, now)) : filtered),
    [filtered, triage, now]
  )
  const groups = useMemo(() => groupEnquiries(visible, now), [visible, now])

  const clearAll = () => {
    setSearch('')
    setFilters(EMPTY_FILTERS)
    setTriage(null)
  }

  const refresh = useCallback(() => router.refresh(), [router])

  const contact = useCallback(
    async (enquiry: Enquiry, channel: TouchChannel) => {
      setBusyLeadId(enquiry.id)
      const result = await logLeadTouch(enquiry, channel)
      setBusyLeadId(null)
      if (!result.ok) {
        toast.error(result.error)
        return
      }
      setPrompt({ enquiry, channel, touchCount: result.touchCount })
    },
    []
  )

  const actions: EnquiryRowActions = useMemo(
    () => ({
      onCall: (enquiry) => void contact(enquiry, 'call'),
      onLogTouch: (enquiry) => void contact(enquiry, 'manual'),
      onBook: (enquiry) => setModal({ kind: 'book', enquiry }),
      onAiDraft: (enquiry) => setModal({ kind: 'ai', enquiry }),
      onChangeStatus: async (enquiry: Enquiry, status: EnquiryStatus) => {
        if (status === enquiry.status) return
        // Converting books a stay, and losing needs a reason — each has its own form.
        if (status === 'converted') return setModal({ kind: 'book', enquiry })
        if (status === 'lost') return setModal({ kind: 'lost', enquiry })
        const result = await updateLeadStatus(enquiry, status)
        if (!result.ok) {
          toast.error(result.error)
          return
        }
        toast.success('Status updated')
        refresh()
      },
      onMarkLost: (enquiry) => setModal({ kind: 'lost', enquiry }),
      onEdit: (enquiry) => setModal({ kind: 'edit', enquiry }),
      onDelete: (enquiry) => setModal({ kind: 'delete', enquiry }),
    }),
    [contact, refresh]
  )

  const chipsExtra = [
    ...(triage ? [{ label: `Showing: ${TRIAGE_LABELS[triage]}`, onRemove: () => setTriage(null) }] : []),
    ...(search.trim() ? [{ label: `Search: ${search.trim()}`, onRemove: () => setSearch('') }] : []),
  ]
  const anyNarrowing = !!triage || !!search.trim() || activeFilterCount(filters) > 0

  return (
    <>
      <EnquiryTriageCards counts={counts} active={triage} onSelect={setTriage} />

      <section className="overflow-hidden rounded-[14px] border border-[#E4E7EC] bg-white">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 border-b border-[#E4E7EC] px-4 py-3.5 sm:px-5">
          <QuickDateFilter hrefBase="/enquiries" />
          <label className="flex h-10 w-full items-center gap-2 rounded-[10px] border border-[#E4E7EC] px-3 text-[#5A6270] focus-within:ring-2 focus-within:ring-[#0B66C3] sm:w-[300px]">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by name, phone or note"
              aria-label="Filter enquiries"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#16191F] outline-none placeholder:text-[#8A93A1]"
            />
          </label>
          <EnquiryFiltersButton filters={filters} packages={treatments} onChange={setFilters} />
          <span className="text-[13px] text-[#5A6270] sm:ml-auto">
            {visible.length} {visible.length === 1 ? 'enquiry' : 'enquiries'} · grouped by next step
          </span>
        </div>

        <EnquiryFilterChips filters={filters} onChange={setFilters} extra={chipsExtra} onClearAll={clearAll} />

        {enquiries.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#5A6270]">
            No enquiries in this period. Pick another date range, or add a enquiry.
          </p>
        ) : visible.length === 0 ? (
          <p className="px-5 py-12 text-center text-sm text-[#5A6270]">
            No enquiries match.{' '}
            {anyNarrowing && (
              <button type="button" onClick={clearAll} className="font-medium text-[#0B66C3] hover:text-[#084F97]">
                Clear filters
              </button>
            )}
          </p>
        ) : (
          <>
            <div
              className={cn(
                'hidden h-11 items-center gap-4 border-b border-[#E4E7EC] bg-[#FAFBFC] px-5 text-xs font-semibold uppercase tracking-[0.04em] text-[#5A6270] xl:grid',
                LEAD_GRID_COLUMNS
              )}
            >
              <span>Guest</span>
              <span>Interest</span>
              <span>Source</span>
              <span>Next step</span>
              <span>Came in</span>
              <span />
            </div>

            {GROUP_ORDER.map((group) => {
              const rows = groups[group]
              if (rows.length === 0) return null

              // Closed starts folded away unless you asked for converted enquiries.
              const collapsible = group === 'closed'
              const open = !collapsible || closedOpen || triage === 'converted'
              const limit = expanded.has(group) ? Infinity : GROUP_PAGE[group]
              const hidden = rows.length - Math.min(rows.length, limit)
              const headerClass = cn(
                'flex h-[38px] w-full items-center gap-2 border-b px-4 text-left text-[13px] font-semibold sm:px-5',
                GROUP_HEADER[group]
              )
              const headerContent = (
                <>
                  {GROUP_LABELS[group]} <span className="count font-normal">{rows.length}</span>
                </>
              )

              return (
                <div key={group}>
                  {collapsible ? (
                    <button
                      type="button"
                      aria-expanded={open}
                      onClick={() => setClosedOpen((v) => !v)}
                      className={cn(headerClass, 'hover:brightness-[0.98]')}
                    >
                      <ChevronDown className={cn('h-4 w-4 transition-transform', !open && '-rotate-90')} aria-hidden />
                      {headerContent}
                    </button>
                  ) : (
                    <div className={headerClass}>{headerContent}</div>
                  )}

                  {open &&
                    rows.slice(0, limit).map((enquiry) => (
                      <EnquiryRow
                        key={enquiry.id}
                        enquiry={enquiry}
                        lastOutcome={lastOutcomes[enquiry.id]}
                        now={now}
                        clinicName={clinicName}
                        busy={busyLeadId === enquiry.id}
                        onOpen={setSelectedLead}
                        onContact={(l, channel) => void contact(l, channel)}
                        actions={actions}
                      />
                    ))}

                  {open && hidden > 0 && (
                    <button
                      type="button"
                      onClick={() => setExpanded((prev) => new Set(prev).add(group))}
                      className="flex h-[52px] w-full items-center justify-center border-b border-[#EEF0F3] text-sm font-medium text-[#0B66C3] hover:bg-[#F7FAFE] hover:text-[#084F97]"
                    >
                      Show {hidden} more {MORE_NOUN[group]}
                    </button>
                  )}
                </div>
              )
            })}
          </>
        )}
      </section>

      {selectedLead && <EnquiryDrawer key={selectedLead.id} enquiry={selectedLead} onClose={() => setSelectedLead(null)} />}

      {modal?.kind === 'book' && (
        <ConvertEnquiryModal
          enquiry={modal.enquiry}
          hideTrigger
          open
          onOpenChange={(open) => !open && setModal(null)}
          onSuccess={() => refresh()}
        />
      )}
      {modal?.kind === 'ai' && (
        <AiWhatsAppSuggest
          enquiry={modal.enquiry}
          hideTrigger
          open
          onOpenChange={(open) => !open && setModal(null)}
          onOpenWhatsApp={() => void contact(modal.enquiry, 'whatsapp')}
        />
      )}
      {modal?.kind === 'lost' && (
        <MarkLostModal enquiry={modal.enquiry} open onOpenChange={(open) => !open && setModal(null)} onSuccess={refresh} />
      )}
      {modal?.kind === 'edit' && (
        <EditEnquiryModal enquiry={modal.enquiry} open onOpenChange={(open) => !open && setModal(null)} onSuccess={refresh} />
      )}
      {modal?.kind === 'delete' && (
        <DeleteEnquiryModal
          enquiry={modal.enquiry}
          open
          onOpenChange={(open) => !open && setModal(null)}
          onSuccess={() => {
            if (selectedLead?.id === modal.enquiry.id) setSelectedLead(null)
            refresh()
          }}
        />
      )}

      {prompt && (
        <TouchOutcomePrompt
          enquiry={prompt.enquiry}
          channel={prompt.channel}
          touchCount={prompt.touchCount}
          onDone={() => {
            setPrompt(null)
            refresh()
          }}
        />
      )}
    </>
  )
}
