'use client'

import { useEffect, useMemo, useState } from 'react'
import { MessageCircle, X, Search, Edit2, Star, BedDouble } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter, useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import { differenceInCalendarDays, parseISO, format } from 'date-fns'
import { cn, getWhatsAppUrl, formatIndianPhone, STAY_STATUS_LABELS } from '@/lib/utils'
import { useFrozenSort } from '@/hooks/useFrozenSort'
import { usePagination } from '@/hooks/usePagination'
import { SortableTh } from '@/components/data-table/SortableTh'
import { TablePaginationFooter } from '@/components/data-table/TablePaginationFooter'
import { EditStayModal } from './EditStayModal'
import { AskReviewDialog, type AskGuest } from '@/components/reviews/AskReviewDialog'
import { useReviewRequests } from '@/hooks/useReviewRequests'
import { REVIEW_STATE_LABELS, currentRequestFor, isOpenState, shortReviewDate } from '@/lib/review-requests'
import type { Stay, StayStatus } from '@/types'

const statusStyles: Record<StayStatus, string> = {
  confirmed: 'bg-sky-50 text-sky-700 border border-sky-200',
  checked_in: 'bg-amber-50 text-amber-700 border border-amber-200',
  checked_out: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
  cancelled: 'bg-red-50 text-red-700 border border-red-200',
}

type SortKey = 'guest_name' | 'check_in_date' | 'room_package' | 'status'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'guest_name', label: 'Guest & Phone' },
  { key: 'check_in_date', label: 'Stay dates' },
  { key: 'room_package', label: 'Room / Package' },
  { key: 'status', label: 'Status' },
]

function sortValue(stay: Stay, key: SortKey): number | string {
  switch (key) {
    case 'guest_name':
      return (stay.guest?.name ?? '').toLowerCase()
    case 'check_in_date':
      return stay.check_in_date || ''
    case 'room_package':
      return (stay.room_package ?? '').toLowerCase()
    case 'status':
      return stay.status
  }
}

function prettyDate(dateStr: string): string {
  try {
    return format(parseISO(dateStr), 'd MMM yyyy')
  } catch {
    return dateStr
  }
}

function nights(stay: Stay): number {
  try {
    return Math.max(1, differenceInCalendarDays(parseISO(stay.check_out_date), parseISO(stay.check_in_date)))
  } catch {
    return 1
  }
}

export function StayList({ stays, hasRange = false }: { stays: Stay[]; hasRange?: boolean }) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [selectedStay, setSelectedStay] = useState<Stay | null>(null)
  const [statusFilter, setStatusFilter] = useState<StayStatus | 'all'>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [reviewAsk, setReviewAsk] = useState<{ guest: AskGuest; stayId: string } | null>(null)

  // Review state for guests with a checked-out stay in this list.
  const checkedOutGuestIds = useMemo(
    () => [...new Set(stays.filter((a) => a.status === 'checked_out' && a.guest_id).map((a) => a.guest_id))],
    [stays]
  )
  const { settings: reviewSettings, byGuest: reviewsByGuest } = useReviewRequests(checkedOutGuestIds)
  const tenantName = reviewSettings?.tenantName ?? ''

  // Deep-link from global search (?apptId=...): open that stay once, then clean the URL.
  useEffect(() => {
    const apptId = searchParams.get('apptId')
    if (!apptId) return
    const match = stays.find((a) => a.id === apptId)
    if (match) setSelectedStay(match)
    router.replace('/stays', { scroll: false })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, stays])

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return stays.filter((a) => {
      if (statusFilter !== 'all' && a.status !== statusFilter) return false
      if (
        q &&
        !(a.guest?.name || '').toLowerCase().includes(q) &&
        !(a.guest?.phone || '').includes(q) &&
        !(a.host_name || '').toLowerCase().includes(q) &&
        !(a.room_package || '').toLowerCase().includes(q) &&
        !(a.notes || '').toLowerCase().includes(q)
      ) {
        return false
      }
      return true
    })
  }, [stays, statusFilter, searchQuery])

  const { sorted, sortKey, sortDir, toggleSort } = useFrozenSort<Stay, SortKey>({
    items: filtered,
    getId: (a) => a.id,
    sortValue,
    initialSortKey: 'check_in_date',
    ascKeys: ['guest_name', 'check_in_date', 'room_package'],
  })

  const { paged, page, pageCount, pageSize, pageStart, setPage, setPageSize } = usePagination(sorted)

  function handleSort(key: SortKey) {
    toggleSort(key)
    setPage(1)
  }

  function updateStatusFilter(value: string) {
    setStatusFilter(value as StayStatus | 'all')
    setPage(1)
  }

  async function updateStatus(id: string, status: StayStatus) {
    const supabase = createClient()
    const { error } = await supabase
      .from('stays')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id)

    if (error) {
      toast.error('Failed to update status')
      return
    }

    toast.success(`Status changed to ${STAY_STATUS_LABELS[status]}`)

    if (status === 'cancelled') {
      try {
        const r = await fetch(`/api/stays/${id}/alerts/cancelled`, { method: 'POST' })
        if (r.ok) {
          const j = (await r.json()) as { email?: string; push?: { sent?: number } }
          const emailed = j.email === 'sent'
          const pushed = (j.push?.sent ?? 0) > 0
          if (emailed || pushed) {
            toast.info(
              [emailed ? 'Email sent' : null, pushed ? `Push: ${j.push?.sent} device(s)` : null]
                .filter(Boolean)
                .join(' · ')
            )
          }
        }
      } catch {
        /* non-blocking */
      }
    }

    router.refresh()
  }

  if (stays.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400 text-sm">
        {hasRange ? 'No stays in this date range.' : 'No upcoming stays. Pick a date range above to look back.'}
      </div>
    )
  }

  return (
    <>
      {reviewAsk ? (
        <AskReviewDialog guest={reviewAsk.guest} stayId={reviewAsk.stayId} onClose={() => setReviewAsk(null)} />
      ) : null}

      {selectedStay && <EditStayModal stay={selectedStay} onClose={() => setSelectedStay(null)} />}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
          <input
            type="text"
            placeholder="Search guest, phone, room or package…"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value)
              setPage(1)
            }}
            className="w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 py-1.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-brand"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        <select
          value={statusFilter}
          onChange={(e) => updateStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand"
        >
          <option value="all">All Statuses</option>
          {Object.entries(STAY_STATUS_LABELS).map(([val, label]) => (
            <option key={val} value={val}>
              {label}
            </option>
          ))}
        </select>

        {(statusFilter !== 'all' || searchQuery) && (
          <button
            type="button"
            onClick={() => {
              setStatusFilter('all')
              setSearchQuery('')
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
          >
            <X className="h-3.5 w-3.5" />
            Clear filters
          </button>
        )}

        <span className="ml-auto text-xs text-gray-400">
          {sorted.length} of {stays.length} stay{stays.length === 1 ? '' : 's'}
        </span>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-12 text-center text-sm text-gray-400">
          No stays match this filter.
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {COLUMNS.map((col) => (
                    <SortableTh
                      key={col.key}
                      active={sortKey === col.key}
                      dir={sortDir}
                      onClick={() => handleSort(col.key)}
                      className="px-5 py-3 text-left"
                    >
                      {col.label}
                    </SortableTh>
                  ))}
                  <th className="px-5 py-3 text-left">Notes</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paged.map((stay) => (
                  <tr key={stay.id} className="hover:bg-gray-50/80 transition-colors">
                    <td className="px-5 py-3.5">
                      <div className="font-bold text-gray-900">{stay.guest?.name ?? 'Unknown'}</div>
                      <div className="text-xs text-gray-400 font-mono">
                        {stay.guest?.phone ? formatIndianPhone(stay.guest.phone) : ''}
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-gray-700">
                      <div className="font-bold">{prettyDate(stay.check_in_date)}</div>
                      <div className="text-gray-400 text-[11px]">
                        → {prettyDate(stay.check_out_date)} · {nights(stay)} night{nights(stay) === 1 ? '' : 's'}
                      </div>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-gray-800">
                      <div className="font-medium flex items-center gap-1">
                        <BedDouble className="w-3 h-3 text-brand" />
                        {stay.room_package || 'Not set'}
                      </div>
                      <div className="text-[11px] text-gray-500 mt-0.5">
                        {stay.party_size ? `${stay.party_size} guest${stay.party_size === 1 ? '' : 's'}` : ''}
                        {stay.host_name ? `${stay.party_size ? ' · ' : ''}Host ${stay.host_name}` : ''}
                      </div>
                    </td>

                    <td className="px-5 py-3.5">
                      <select
                        value={stay.status}
                        onChange={(e) => updateStatus(stay.id, e.target.value as StayStatus)}
                        className={cn(
                          'text-xs font-semibold px-2.5 py-1 rounded-full border cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand',
                          statusStyles[stay.status as StayStatus]
                        )}
                      >
                        {Object.entries(STAY_STATUS_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-5 py-3.5 text-xs text-gray-500 max-w-[200px]">
                      {stay.notes && <div className="truncate">{stay.notes}</div>}
                      {stay.cancellation_reason && (
                        <div className="text-red-600 font-medium text-[11px] truncate">
                          Reason: {stay.cancellation_reason}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3.5 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedStay(stay)}
                          className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-800 transition-colors"
                          title="Edit Stay"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>

                        {stay.guest?.phone && (
                          <a
                            href={getWhatsAppUrl(
                              stay.guest.phone,
                              `Hi ${stay.guest.name}, this is a reminder about your stay${tenantName ? ` at ${tenantName}` : ''} from ${prettyDate(stay.check_in_date)} to ${prettyDate(stay.check_out_date)}. Please reply to confirm.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-lg text-green-600 hover:bg-green-50 transition-colors"
                            title="Send WhatsApp reminder"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        )}

                        {stay.status === 'checked_out' && stay.guest?.phone && stay.guest_id && reviewSettings?.enabled
                          ? (() => {
                              const current = currentRequestFor(reviewsByGuest.get(stay.guest_id) ?? [])
                              if (current && (isOpenState(current.state) || current.state === 'reviewed')) return null
                              const tip = current
                                ? `${REVIEW_STATE_LABELS[current.state]}, asked ${shortReviewDate(current.asked_at)}. Ask for a Google review`
                                : 'Not asked yet. Ask for a Google review'
                              return (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setReviewAsk({
                                      guest: { id: stay.guest_id, name: stay.guest?.name ?? '', phone: stay.guest?.phone ?? '' },
                                      stayId: stay.id,
                                    })
                                  }
                                  className="p-1.5 rounded-lg text-amber-500 hover:bg-amber-50 transition-colors"
                                  title={tip}
                                  aria-label="Ask for a Google review"
                                >
                                  <Star className="w-4 h-4" />
                                </button>
                              )
                            })()
                          : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <TablePaginationFooter
            totalCount={sorted.length}
            pageStart={pageStart}
            pageSize={pageSize}
            page={page}
            pageCount={pageCount}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}
    </>
  )
}
