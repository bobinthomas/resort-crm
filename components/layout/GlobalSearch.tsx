'use client'

import { useState, useEffect, useRef } from 'react'
import { Search, X, Activity, Users, Calendar } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'

type SearchResult =
  | { type: 'enquiry'; id: string; name: string; sub: string }
  | { type: 'guest'; id: string; name: string; sub: string }
  | { type: 'stay'; id: string; name: string; sub: string }

const TYPE_META = {
  enquiry: { icon: Activity, label: 'Enquiry' },
  guest: { icon: Users, label: 'Guest' },
  stay: { icon: Calendar, label: 'Stay' },
}

function hrefForResult(r: SearchResult): string {
  switch (r.type) {
    case 'guest':
      return `/guests/${r.id}`
    case 'enquiry':
      return `/enquiries?enquiryId=${r.id}`
    case 'stay':
      return `/stays?apptId=${r.id}`
  }
}

export function GlobalSearch({ prominent = false }: { prominent?: boolean }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const router = useRouter()
  const latestQueryRef = useRef(0)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        inputRef.current?.focus()
        setOpen(true)
      }
      if (e.key === 'Escape') {
        setOpen(false)
        setQuery('')
        inputRef.current?.blur()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useEffect(() => {
    function onMouseDown(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', onMouseDown)
    return () => document.removeEventListener('mousedown', onMouseDown)
  }, [])

  useEffect(() => {
    if (query.length < 2) {
      setResults([])
      return
    }
    const t = setTimeout(async () => {
      const requestId = ++latestQueryRef.current
      setLoading(true)
      const supabase = createClient()
      const q = `%${query}%`

      const [enquiriesRes, guestsRes] = await Promise.all([
        supabase
          .from('enquiries')
          .select('id, guest_name, phone')
          .or(`guest_name.ilike.${q},phone.ilike.${q}`)
          .limit(4),
        supabase
          .from('guests')
          .select('id, name, phone')
          .or(`name.ilike.${q},phone.ilike.${q}`)
          .limit(4),
      ])

      const out: SearchResult[] = []

      for (const l of enquiriesRes.data ?? []) {
        out.push({ type: 'enquiry', id: l.id, name: l.guest_name, sub: l.phone })
      }

      const guests: any[] = guestsRes.data ?? []
      for (const p of guests) {
        out.push({ type: 'guest', id: p.id, name: p.name, sub: p.phone })
      }

      if (guests.length > 0) {
        const ids = guests.map((p) => p.id)
        const apptRes = await supabase
          .from('stays')
          .select('id, check_in_date, check_out_date, guest_id')
          .in('guest_id', ids)
          .order('check_in_date', { ascending: true })
          .limit(3)

        const guestMap = Object.fromEntries(guests.map((p) => [p.id, p.name]))
        for (const a of apptRes.data ?? []) {
          out.push({
            type: 'stay',
            id: a.id,
            name: guestMap[a.guest_id] ?? 'Stay',
            sub: `${new Date(a.check_in_date).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })} → ${new Date(a.check_out_date).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}`,
          })
        }
      }

      if (requestId !== latestQueryRef.current) return
      setResults(out)
      setLoading(false)
    }, 300)
    return () => clearTimeout(t)
  }, [query])

  function handleSelect(r: SearchResult) {
    setOpen(false)
    setQuery('')
    router.push(hrefForResult(r))
  }

  const showDropdown = open && query.length >= 2

  return (
    <div
      ref={containerRef}
      className={cn(
        'relative w-full',
        prominent &&
          'rounded-panel border-2 border-line bg-white p-1 shadow-[0_2px_8px_rgba(15,23,42,0.06)] transition-shadow focus-within:border-brand focus-within:shadow-[0_4px_20px_rgba(31,111,235,0.12)]'
      )}
    >
      <div className="relative">
        <Search
          className={cn(
            'pointer-events-none absolute top-1/2 -translate-y-1/2 text-ink-3',
            prominent ? 'left-4 h-5 w-5' : 'left-3 h-3.5 w-3.5 text-gray-400'
          )}
          aria-hidden
        />
        <input
          ref={inputRef}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          placeholder="Search guests, enquiries, stays…"
          aria-label="Search guests, enquiries, and stays"
          className={cn(
            'w-full text-ink transition-colors placeholder:text-ink-3 focus:outline-none',
            prominent
              ? 'h-11 rounded-[10px] border-0 bg-bg pl-12 pr-14 text-base font-medium md:h-12 md:pl-12 md:text-[15px] focus:ring-2 focus:ring-brand focus:ring-offset-0'
              : 'h-[34px] rounded-control border border-line bg-[#f8fafb] pl-8 pr-12 text-sm focus:ring-2 focus:ring-brand focus:ring-offset-2 focus:ring-offset-bg'
          )}
        />
        {!query ? (
          <span
            className={cn(
              'absolute top-1/2 -translate-y-1/2 font-semibold text-ink-3',
              prominent ? 'right-4 text-xs md:text-sm' : 'right-3 text-[11px]'
            )}
          >
            ⌘K
          </span>
        ) : (
          <button
            type="button"
            onClick={() => {
              setQuery('')
              setResults([])
            }}
            className={cn(
              'absolute top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink',
              prominent ? 'right-3 p-1' : 'right-3'
            )}
            aria-label="Clear search"
          >
            <X className={cn(prominent ? 'h-4 w-4' : 'h-3 w-3')} />
          </button>
        )}
      </div>

      {showDropdown && (
        <div
          className={cn(
            'absolute left-0 right-0 z-50 mt-1 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg',
            prominent && 'rounded-panel border-line-2 shadow-xl'
          )}
        >
          {results.length > 0 ? (
            results.map((r) => {
              const { icon: Icon, label } = TYPE_META[r.type]
              return (
                <button
                  key={`${r.type}-${r.id}`}
                  onClick={() => handleSelect(r)}
                  className="flex items-center gap-3 w-full px-3 py-2.5 text-left hover:bg-gray-50 border-b border-gray-50 last:border-0"
                >
                  <Icon className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-gray-800 truncate">{r.name}</p>
                    <p className="text-[10px] text-gray-400">
                      {label} · {r.sub}
                    </p>
                  </div>
                </button>
              )
            })
          ) : loading ? (
            <p className="px-3 py-3 text-xs text-gray-400 text-center">Searching…</p>
          ) : (
            <p className="px-3 py-3 text-xs text-gray-400 text-center">
              No results for &ldquo;{query}&rdquo;
            </p>
          )}
        </div>
      )}
    </div>
  )
}
