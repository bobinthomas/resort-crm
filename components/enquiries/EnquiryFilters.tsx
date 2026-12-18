'use client'

import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, X } from 'lucide-react'
import { LEAD_SOURCES, LEAD_STATUS_LABELS } from '@/lib/utils'
import type { EnquiryStatus } from '@/types'

export type EnquiryFilterState = {
  statuses: EnquiryStatus[]
  sources: string[]
  packages: string[]
}

export const EMPTY_FILTERS: EnquiryFilterState = { statuses: [], sources: [], packages: [] }

/** Enquiries with no treatment interest are filtered under this label. */
export const NO_PACKAGE = 'Not specified'

type Category = keyof EnquiryFilterState

function toggle<T>(list: T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export function activeFilterCount(filters: EnquiryFilterState): number {
  return filters.statuses.length + filters.sources.length + filters.packages.length
}

function FilterSection({
  label,
  options,
  selected,
  onToggle,
}: {
  label: string
  options: { value: string; label: string }[]
  selected: string[]
  onToggle: (value: string) => void
}) {
  if (options.length === 0) return null
  return (
    <DropdownMenu.Group>
      <DropdownMenu.Label className="px-3 pb-1 pt-2 text-xs font-semibold uppercase tracking-[0.04em] text-[#5A6270]">
        {label}
      </DropdownMenu.Label>
      {options.map((o) => (
        <DropdownMenu.CheckboxItem
          key={o.value}
          checked={selected.includes(o.value)}
          // Keep the menu open so several filters can be ticked in one go.
          onSelect={(e) => e.preventDefault()}
          onCheckedChange={() => onToggle(o.value)}
          className="group flex h-9 cursor-pointer items-center gap-2.5 rounded-lg px-3 text-sm text-[#16191F] outline-none data-[highlighted]:bg-[#F1F5FA]"
        >
          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border border-[#CBD2DC] group-data-[state=checked]:border-[#0B66C3] group-data-[state=checked]:bg-[#0B66C3]">
            <DropdownMenu.ItemIndicator>
              <Check className="h-3 w-3 text-white" strokeWidth={3} />
            </DropdownMenu.ItemIndicator>
          </span>
          <span className="truncate">{o.label}</span>
        </DropdownMenu.CheckboxItem>
      ))}
    </DropdownMenu.Group>
  )
}

/** "Filters" button: status, source and treatment, several at once. */
export function EnquiryFiltersButton({
  filters,
  packages,
  onChange,
}: {
  filters: EnquiryFilterState
  packages: string[]
  onChange: (next: EnquiryFilterState) => void
}) {
  const count = activeFilterCount(filters)
  const set = (category: Category, value: string) =>
    onChange({ ...filters, [category]: toggle(filters[category] as string[], value) })

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          className="flex h-10 shrink-0 items-center gap-2 rounded-[10px] border border-[#E4E7EC] bg-white px-3.5 text-sm font-medium text-[#16191F] hover:bg-[#FAFBFC] data-[state=open]:border-[#B9C6D6] data-[state=open]:bg-[#EEF2F7]"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filters
          {count > 0 && (
            <span className="rounded-full bg-[#0B66C3] px-1.5 text-xs font-semibold leading-5 text-white">{count}</span>
          )}
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          collisionPadding={16}
          className="z-50 max-h-[min(70vh,var(--radix-dropdown-menu-content-available-height))] w-64 overflow-y-auto rounded-xl border border-[#E4E7EC] bg-white p-1.5 shadow-[0_12px_32px_rgba(16,24,40,0.14)]"
        >
          <FilterSection
            label="Status"
            options={(Object.keys(LEAD_STATUS_LABELS) as EnquiryStatus[]).map((s) => ({ value: s, label: LEAD_STATUS_LABELS[s] }))}
            selected={filters.statuses}
            onToggle={(v) => set('statuses', v)}
          />
          <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-[#EEF0F3]" />
          <FilterSection
            label="Source"
            options={LEAD_SOURCES.map((s) => ({ value: s, label: s }))}
            selected={filters.sources}
            onToggle={(v) => set('sources', v)}
          />
          {packages.length > 0 && <DropdownMenu.Separator className="mx-1 my-1.5 h-px bg-[#EEF0F3]" />}
          <FilterSection
            label="Room / Package"
            options={packages.map((t) => ({ value: t, label: t }))}
            selected={filters.packages}
            onToggle={(v) => set('packages', v)}
          />
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

function Chip({ label, onRemove }: { label: string; onRemove: () => void }) {
  return (
    <span className="inline-flex h-7 max-w-full items-center gap-1 rounded-full bg-[#F1F3F6] pl-2.5 pr-1 text-[13px] text-[#3D4450]">
      <span className="truncate">{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[#5A6270] hover:bg-[#E2E6EC] hover:text-[#16191F]"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </span>
  )
}

/** One removable chip per active filter, plus "Clear all". */
export function EnquiryFilterChips({
  filters,
  onChange,
  extra,
  onClearAll,
}: {
  filters: EnquiryFilterState
  onChange: (next: EnquiryFilterState) => void
  /** Chips owned by the parent (e.g. the selected count card), shown first. */
  extra?: { label: string; onRemove: () => void }[]
  onClearAll: () => void
}) {
  const chips = [
    ...(extra ?? []),
    ...filters.statuses.map((s) => ({
      label: `Status: ${LEAD_STATUS_LABELS[s]}`,
      onRemove: () => onChange({ ...filters, statuses: filters.statuses.filter((v) => v !== s) }),
    })),
    ...filters.sources.map((s) => ({
      label: `Source: ${s}`,
      onRemove: () => onChange({ ...filters, sources: filters.sources.filter((v) => v !== s) }),
    })),
    ...filters.packages.map((t) => ({
      label: `Room / Package: ${t}`,
      onRemove: () => onChange({ ...filters, packages: filters.packages.filter((v) => v !== t) }),
    })),
  ]
  if (chips.length === 0) return null

  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-[#E4E7EC] px-4 py-2.5 sm:px-5">
      {chips.map((c) => (
        <Chip key={c.label} label={c.label} onRemove={c.onRemove} />
      ))}
      <button type="button" onClick={onClearAll} className="ml-1 text-[13px] font-medium text-[#0B66C3] hover:text-[#084F97]">
        Clear all
      </button>
    </div>
  )
}
