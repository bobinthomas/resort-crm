'use client'

import { useMemo, useState } from 'react'
import { formatDistanceToNow, format } from 'date-fns'
import {
  MessageCircle,
  X,
  Search,
  Download,
  Phone,
  Tag,
  User,
  ExternalLink,
} from 'lucide-react'
import { getWhatsAppUrl, formatIndianPhone, displayName, ENQUIRY_SOURCES, parseDbDate, GUEST_TYPE_LABELS, PREFERRED_CHANNEL_LABELS } from '@/lib/utils'
import { useFrozenSort } from '@/hooks/useFrozenSort'
import { usePagination } from '@/hooks/usePagination'
import { SortableTh } from '@/components/data-table/SortableTh'
import { TablePaginationFooter } from '@/components/data-table/TablePaginationFooter'
import { GuestDetailDrawer } from './GuestDetailDrawer'
import type { Guest } from '@/types'

type SortKey = 'name' | 'source' | 'city' | 'created_at'

const COLUMNS: { key: SortKey; label: string; className?: string }[] = [
  { key: 'name', label: 'Guest Name & Phone' },
  { key: 'source', label: 'Source' },
  { key: 'city', label: 'Type / Channel' },
  { key: 'created_at', label: 'Added', className: 'px-5 py-3 text-left hidden sm:table-cell' },
]

export function parseTags(tags: any): string[] {
  if (!tags) return []
  if (Array.isArray(tags)) return tags
  if (typeof tags === 'string') {
    try {
      const parsed = JSON.parse(tags)
      if (Array.isArray(parsed)) return parsed
    } catch {
      return tags.split(',').map((t) => t.trim()).filter(Boolean)
    }
  }
  return []
}

function sortValue(guest: Guest, key: SortKey): number | string {
  switch (key) {
    case 'name':
      return (guest.name || '').toLowerCase()
    case 'source':
      return (guest.source || '').toLowerCase()
    case 'city':
      return (guest.city || '').toLowerCase()
    case 'created_at':
      return guest.created_at ? parseDbDate(guest.created_at).getTime() : Date.now()
  }
}

export function GuestList({ guests = [] }: { guests: Guest[] }) {
  const [selectedGuest, setSelectedGuest] = useState<Guest | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [sourceFilter, setSourceFilter] = useState<string>('all')
  const [tagFilter, setTagFilter] = useState<string>('all')

  // Collect all unique tags from guests dataset safely
  const allTags = useMemo(() => {
    const set = new Set<string>()
    guests.forEach((p) => {
      const tagList = parseTags(p.tags)
      tagList.forEach((t) => set.add(t))
    })
    return Array.from(set)
  }, [guests])

  const filtered = useMemo(() => {
    const q = searchQuery.toLowerCase().trim()
    return guests.filter((p) => {
      const tagList = parseTags(p.tags)
      // Search filter
      if (
        q &&
        !(p.name || '').toLowerCase().includes(q) &&
        !(p.phone || '').includes(q) &&
        !(p.email || '').toLowerCase().includes(q) &&
        !(p.city || '').toLowerCase().includes(q) &&
        !(p.notes || '').toLowerCase().includes(q) &&
        !tagList.some((t) => t.toLowerCase().includes(q))
      ) {
        return false
      }

      // Source filter
      if (sourceFilter !== 'all' && p.source !== sourceFilter) return false

      // Tag filter
      if (tagFilter !== 'all' && !tagList.includes(tagFilter)) return false

      return true
    })
  }, [guests, searchQuery, sourceFilter, tagFilter])

  const { sorted, sortKey, sortDir, toggleSort } = useFrozenSort<Guest, SortKey>({
    items: filtered,
    getId: (p) => p.id,
    sortValue,
    initialSortKey: 'created_at',
    ascKeys: ['name', 'source', 'city'],
  })

  const { paged, page, pageCount, pageSize, pageStart, setPage, setPageSize } = usePagination(sorted)

  function handleSort(key: SortKey) {
    toggleSort(key)
    setPage(1)
  }

  function clearFilters() {
    setSearchQuery('')
    setSourceFilter('all')
    setTagFilter('all')
    setPage(1)
  }

  function exportCSV() {
    if (sorted.length === 0) return
    const headers = ['ID', 'Name', 'Phone', 'Email', 'Source', 'Gender', 'DOB', 'City', 'Address', 'Tags', 'Created At']
    const rows = sorted.map((p) => [
      p.id,
      `"${(p.name || '').replace(/"/g, '""')}"`,
      `"${p.phone || ''}"`,
      `"${p.email || ''}"`,
      `"${p.source || ''}"`,
      `"${p.gender || ''}"`,
      `"${p.dob || ''}"`,
      `"${p.city || ''}"`,
      `"${(p.address || '').replace(/"/g, '""')}"`,
      `"${parseTags(p.tags).join(', ')}"`,
      `"${p.created_at || ''}"`,
    ])

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const encodedUri = encodeURI(csvContent)
    const link = document.createElement('a')
    link.setAttribute('href', encodedUri)
    link.setAttribute('download', `resortflow_guests_${format(new Date(), 'yyyy-MM-dd')}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
  }

  const filtersActive = searchQuery !== '' || sourceFilter !== 'all' || tagFilter !== 'all'

  if (guests.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-12 text-center text-gray-400 text-sm">
        No guests yet. Guests are created automatically when a enquiry is converted.
      </div>
    )
  }

  return (
    <>
      {selectedGuest && (
        <GuestDetailDrawer
          guest={selectedGuest}
          onClose={() => setSelectedGuest(null)}
        />
      )}

      {/* Filter & Toolbar Header */}
      <div className="mb-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          {/* Search Bar */}
          <div className="relative min-w-[220px] flex-1">
            <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search name, phone, email, tags, or city…"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setPage(1)
              }}
              className="w-full rounded-lg border border-gray-200 bg-white pl-9 pr-3 py-1.5 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-brand"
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

          {/* Source Filter */}
          <select
            value={sourceFilter}
            onChange={(e) => {
              setSourceFilter(e.target.value)
              setPage(1)
            }}
            aria-label="Filter by source"
            className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="all">All Sources</option>
            {ENQUIRY_SOURCES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          {/* Tags Filter */}
          {allTags.length > 0 && (
            <select
              value={tagFilter}
              onChange={(e) => {
                setTagFilter(e.target.value)
                setPage(1)
              }}
              aria-label="Filter by tag"
              className="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 focus:outline-none focus:ring-2 focus:ring-brand"
            >
              <option value="all">All Tags</option>
              {allTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          )}

          {filtersActive && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors"
            >
              <X className="h-3.5 w-3.5" />
              Clear filters
            </button>
          )}

          {/* CSV Export */}
          <button
            type="button"
            onClick={exportCSV}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <Download className="w-3.5 h-3.5 text-brand" />
            Export CSV
          </button>

          <span className="ml-auto text-xs font-medium text-gray-400">
            {sorted.length} of {guests.length} guest{guests.length === 1 ? '' : 's'}
          </span>
        </div>
      </div>

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-gray-100 bg-white p-12 text-center text-sm text-gray-400">
          No guests match these filters.{' '}
          <button type="button" onClick={clearFilters} className="text-brand-deep hover:underline font-medium">
            Clear filters
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-xl shadow-xs border border-gray-100 overflow-hidden">
          {/* Mobile card list */}
          <div className="divide-y divide-gray-100 md:hidden">
            {paged.map((guest) => {
              const tagList = parseTags(guest.tags)
              return (
                <button
                  key={guest.id}
                  type="button"
                  onClick={() => setSelectedGuest(guest)}
                  className="block w-full p-4 text-left space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-gray-900 truncate">
                          {displayName(guest.name, 'Unnamed guest')}
                        </span>
                      </div>
                      <span className="mt-0.5 flex items-center gap-1 text-gray-500 font-mono text-[11px]">
                        <Phone className="w-3 h-3 text-gray-400" />
                        {formatIndianPhone(guest.phone || '')}
                      </span>
                    </div>
                    <a
                      href={getWhatsAppUrl(
                        guest.phone || '',
                        `Hi ${guest.name}, how can we help with your stay plans?`
                      )}
                      onClick={(e) => e.stopPropagation()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-1.5 rounded-md text-green-600 hover:bg-green-50 transition-colors shrink-0"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </a>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-gray-600">
                    <span className="font-medium">{guest.source || 'Others'}</span>
                    <span className="text-gray-400">·</span>
                    <span>{guest.guest_type ? GUEST_TYPE_LABELS[guest.guest_type] ?? guest.guest_type : '—'}</span>
                    <span className="text-gray-400">·</span>
                    <span>{guest.whatsapp_opt_in ? 'WA opt-in' : 'No WA opt-in'}</span>
                  </div>

                  {tagList.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {tagList.slice(0, 4).map((t) => (
                        <span key={t} className="rounded bg-purple-50 px-1.5 py-0.2 text-[10px] font-semibold text-purple-700">
                          {t}
                        </span>
                      ))}
                      {tagList.length > 4 && (
                        <span className="text-[10px] text-gray-400">+{tagList.length - 4}</span>
                      )}
                    </div>
                  )}
                </button>
              )
            })}
          </div>

          {/* Desktop table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-100 bg-gray-50/70 text-gray-500 text-xs uppercase tracking-wide">
                  {COLUMNS.map((col) => (
                    <SortableTh
                      key={col.key}
                      active={sortKey === col.key}
                      dir={sortDir}
                      onClick={() => handleSort(col.key)}
                      className={col.className ?? 'text-left px-5 py-3 font-medium'}
                    >
                      {col.label}
                    </SortableTh>
                  ))}
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {paged.map((guest) => {
                  const tagList = parseTags(guest.tags)
                  return (
                    <tr
                      key={guest.id}
                      className="hover:bg-gray-50/80 transition-colors cursor-pointer"
                      onClick={() => setSelectedGuest(guest)}
                    >
                      {/* Guest Name & Phone */}
                      <td className="px-5 py-3.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setSelectedGuest(guest); }}
                            className="font-bold text-gray-900 hover:text-brand-deep text-left transition-colors truncate max-w-[180px]"
                          >
                            {displayName(guest.name, 'Unnamed guest')}
                          </button>

                          {/* Tags preview */}
                          {tagList.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {tagList.slice(0, 2).map((t) => (
                                <span key={t} className="rounded bg-purple-50 px-1.5 py-0.2 text-[10px] font-semibold text-purple-700">
                                  {t}
                                </span>
                              ))}
                              {tagList.length > 2 && (
                                <span className="text-[10px] text-gray-400">+{tagList.length - 2}</span>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="mt-0.5 flex items-center gap-2 text-xs">
                          <a
                            href={`tel:${guest.phone}`}
                            onClick={(e) => e.stopPropagation()}
                            className="text-gray-500 hover:text-brand-deep font-mono text-[11px] flex items-center gap-1"
                          >
                            <Phone className="w-3 h-3 text-gray-400" />
                            {formatIndianPhone(guest.phone || '')}
                          </a>
                        </div>
                      </td>

                      {/* Source */}
                      <td className="px-5 py-3.5 text-xs text-gray-600 font-medium">
                        {guest.source || 'Others'}
                      </td>

                      {/* City / Gender */}
                      <td className="px-5 py-3.5 text-xs text-gray-700">
                        <div>{guest.guest_type ? GUEST_TYPE_LABELS[guest.guest_type] ?? guest.guest_type : '—'}</div>
                        <div className="text-[11px] text-gray-400">{guest.preferred_channel ? PREFERRED_CHANNEL_LABELS[guest.preferred_channel] : 'WhatsApp'}</div>
                      </td>

                      {/* Added Date */}
                      <td className="px-5 py-3.5 text-gray-400 text-xs hidden sm:table-cell">
                        {guest.created_at ? formatDistanceToNow(parseDbDate(guest.created_at), { addSuffix: true }) : '—'}
                      </td>

                      {/* Actions */}
                      <td className="px-5 py-3.5 text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setSelectedGuest(guest)}
                            className="rounded-md border border-gray-200 bg-white px-2.5 py-1 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
                          >
                            Profile
                          </button>

                          <a
                            href={getWhatsAppUrl(
                              guest.phone || '',
                              `Hi ${guest.name}, how can we help with your stay plans?`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-1.5 rounded-md text-green-600 hover:bg-green-50 transition-colors"
                            title="WhatsApp"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </a>
                        </div>
                      </td>
                    </tr>
                  )
                })}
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
