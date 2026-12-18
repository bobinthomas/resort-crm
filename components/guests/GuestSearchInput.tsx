'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import { useEffect, useState, useTransition } from 'react'

export function GuestSearchInput() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [value, setValue] = useState('')
  const [pending, startTransition] = useTransition()

  useEffect(() => {
    setValue(searchParams.get('q') ?? '')
  }, [searchParams])

  function apply(next: string) {
    const p = new URLSearchParams(searchParams.toString())
    const t = next.trim()
    if (t) p.set('q', t)
    else p.delete('q')
    const qs = p.toString()
    startTransition(() => {
      router.push(qs ? `/guests?${qs}` : '/guests')
    })
  }

  return (
    <div className="relative max-w-md">
      <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <input
        type="search"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') apply(value)
        }}
        placeholder="Search name or phone…"
        className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        aria-label="Search guests"
        disabled={pending}
      />
    </div>
  )
}
