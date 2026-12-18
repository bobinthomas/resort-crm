'use client'

import { Download, Filter, Calendar, ChevronDown } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { CustomRange } from '@/lib/api'

type OptionMap = Record<string, string>

/**
 * A native date input reports partial years while one is being typed
 * (e.g. "0002-09-16" after the first keystroke), so only a full, plausible
 * date is committed — otherwise every keystroke would refetch the dashboard.
 */
function isCompleteDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const year = Number(value.slice(0, 4))
  return year >= 2000 && year <= 2100
}

function CustomRangeControl({
  value,
  onChange,
}: {
  value: CustomRange
  onChange: (from: string, to: string) => void
}) {
  const [from, setFrom] = useState(value.from)
  const [to, setTo] = useState(value.to)

  useEffect(() => {
    setFrom(value.from)
    setTo(value.to)
  }, [value.from, value.to])

  const commit = (nextFrom: string, nextTo: string) => {
    if (!isCompleteDate(nextFrom) || !isCompleteDate(nextTo)) return
    if (nextFrom === value.from && nextTo === value.to) return
    onChange(nextFrom, nextTo)
  }

  const inputClass =
    'min-w-0 flex-1 cursor-pointer bg-transparent py-0.5 text-[12.5px] text-ink outline-none'

  return (
    <div className="flex w-full sm:w-auto flex-1 sm:flex-none items-center gap-2 rounded-control border border-line bg-white px-3.5 py-2 text-[12.5px] text-ink shadow-sm focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 focus-within:ring-offset-bg">
      <input
        type="date"
        aria-label="From date"
        className={inputClass}
        value={from}
        max={to || undefined}
        onChange={(event) => {
          setFrom(event.target.value)
          commit(event.target.value, to)
        }}
      />
      <span className="text-ink-3" aria-hidden>
        –
      </span>
      <input
        type="date"
        aria-label="To date"
        className={inputClass}
        value={to}
        min={from || undefined}
        onChange={(event) => {
          setTo(event.target.value)
          commit(from, event.target.value)
        }}
      />
    </div>
  )
}

interface ControlProps {
  label: string
  icon: ReactNode
  value: string
  options: OptionMap
  onChange: (value: string) => void
}

function SelectControl({ label, icon, value, options, onChange }: ControlProps) {
  return (
    <label className="relative flex w-full sm:w-auto flex-1 sm:flex-none items-center rounded-control border border-line bg-white px-3.5 py-2 text-[12.5px] text-ink shadow-sm focus-within:ring-2 focus-within:ring-brand focus-within:ring-offset-2 focus-within:ring-offset-bg">
      <span className="mr-2 text-ink-3 shrink-0">{icon}</span>
      <span className="sr-only">{label}</span>
      <select
        className="w-full sm:max-w-[190px] cursor-pointer appearance-none bg-transparent py-0.5 pr-7 text-[12.5px] text-ink outline-none truncate"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {Object.entries(options).map(([key, labelOption]) => (
          <option key={key} value={key}>
            {labelOption}
          </option>
        ))}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-ink-3" aria-hidden />
    </label>
  )
}

interface Props {
  summary: string
  rangeOptions: OptionMap
  sourceOptions: OptionMap
  activeRange: string
  activeSource: string
  customRange?: CustomRange | null
  onRangeChange: (value: string) => void
  onCustomRangeChange?: (from: string, to: string) => void
  onSourceChange: (value: string) => void
  onExport: () => void
  exportDisabled?: boolean
}

export function TopBar({
  summary,
  rangeOptions,
  sourceOptions,
  activeRange,
  activeSource,
  customRange,
  onRangeChange,
  onCustomRangeChange,
  onSourceChange,
  onExport,
  exportDisabled,
}: Props) {
  return (
    <header className="border-b border-line-2 pb-4 sm:pb-5">
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <h2 className="text-base sm:text-lg font-bold leading-tight text-ink">Performance</h2>
          <p className="mt-0.5 text-[12.5px] sm:text-[13px] font-normal text-ink-2">{summary}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <SelectControl
            label="Source filter"
            icon={<Filter className="h-4 w-4" aria-hidden />}
            value={activeSource}
            options={sourceOptions}
            onChange={onSourceChange}
          />
          <SelectControl
            label="Date range"
            icon={<Calendar className="h-4 w-4" aria-hidden />}
            value={activeRange}
            options={rangeOptions}
            onChange={onRangeChange}
          />
          {activeRange === 'custom' && customRange && onCustomRangeChange && (
            <CustomRangeControl value={customRange} onChange={onCustomRangeChange} />
          )}
          <button
            type="button"
            onClick={onExport}
            disabled={exportDisabled}
            className={`inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-control border border-line px-4 py-2 text-[12.5px] font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand focus-visible:outline-offset-2 ${
              exportDisabled
                ? 'cursor-not-allowed bg-[#fafbfc] text-ink-3'
                : 'bg-white text-ink hover:bg-line-2'
            }`}
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden />
            Export CSV
          </button>
        </div>
      </div>
    </header>
  )
}
