'use client'

import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CalendarRange } from 'lucide-react'

type Props = {
  /** e.g. "/enquiries" — query string is appended here */
  hrefBase: string
  /** When set, hint text for the date field meaning */
  dateLabel?: string
}

export function DateRangeFilter({ hrefBase, dateLabel = 'Date range' }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')

  useEffect(() => {
    setFrom(searchParams.get('from') ?? '')
    setTo(searchParams.get('to') ?? '')
  }, [searchParams])

  function apply(e: React.FormEvent) {
    e.preventDefault()
    const p = new URLSearchParams(searchParams.toString())
    if (from) p.set('from', from)
    else p.delete('from')
    if (to) p.set('to', to)
    else p.delete('to')
    const q = p.toString()
    router.push(q ? `${hrefBase}?${q}` : hrefBase)
  }

  function clear() {
    setFrom('')
    setTo('')
    const p = new URLSearchParams(searchParams.toString())
    p.delete('from')
    p.delete('to')
    const q = p.toString()
    router.push(q ? `${hrefBase}?${q}` : hrefBase)
  }

  return (
    <form
      onSubmit={apply}
      className="flex flex-wrap items-end gap-3 bg-white rounded-xl border border-gray-100 p-4 shadow-sm"
    >
      <div className="flex items-center gap-2 text-gray-500">
        <CalendarRange className="w-4 h-4 shrink-0" />
        <span className="text-xs font-medium uppercase tracking-wide">{dateLabel}</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs text-gray-500">
          From
          <input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="ml-1.5 mt-0.5 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm text-gray-900"
          />
        </label>
        <label className="text-xs text-gray-500">
          To
          <input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="ml-1.5 mt-0.5 block rounded-lg border border-gray-200 px-2 py-1.5 text-sm text-gray-900"
          />
        </label>
      </div>
      <div className="flex gap-2">
        <button
          type="submit"
          className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-sky-700"
        >
          Apply
        </button>
        <button
          type="button"
          onClick={clear}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-600 hover:bg-gray-50"
        >
          Clear
        </button>
      </div>
    </form>
  )
}
