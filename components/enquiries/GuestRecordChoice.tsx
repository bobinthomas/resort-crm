'use client'

import { useEffect, useRef, useState } from 'react'
import { format } from 'date-fns'
import { UserRound } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatIndianPhone, parseDbDate } from '@/lib/utils'
import {
  chooseGuestMatch,
  findGuestsByPhone,
  phoneKey,
  type GuestCandidate,
} from '@/lib/guest-match'

/** '' = nothing chosen yet, 'new' = create a new guest, otherwise a guest id. */
export type GuestChoiceValue = string

/**
 * When booking for a enquiry whose number already belongs to guests, staff
 * say which record this is. Families share numbers, so the app only
 * preselects when it is sure: the enquiry's existing link, the same name, or the
 * only guest with that number. Otherwise nothing is selected and booking
 * waits for a choice, so a click-through can't create a duplicate.
 */
export function useGuestChoice({
  enabled,
  phone,
  name,
  linkedGuestId,
}: {
  enabled: boolean
  phone: string | null | undefined
  name: string | null | undefined
  linkedGuestId?: string | null
}) {
  const key = enabled ? phoneKey(phone) : ''
  const [candidates, setCandidates] = useState<GuestCandidate[]>([])
  const [loadedKey, setLoadedKey] = useState('')
  const [picked, setPicked] = useState<GuestChoiceValue | null>(null)
  const latestKey = useRef(key)

  useEffect(() => {
    latestKey.current = key
    setPicked(null)
    if (!key) {
      setCandidates([])
      setLoadedKey('')
      return
    }
    ;(async () => {
      let found: GuestCandidate[] = []
      try {
        found = await lookUp()
      } catch (e) {
        // Fail open: with no candidates, booking falls back to the automatic match.
        console.warn('Guest lookup failed', e)
      }
      if (latestKey.current !== key) return // a newer number was typed meanwhile
      setCandidates(found)
      setLoadedKey(key)
    })()

    async function lookUp(): Promise<GuestCandidate[]> {
      const supabase = createClient()
      const { data: profile } = await supabase.from('profiles').select('tenant_id').single()
      const tenantId = (profile as { tenant_id?: string } | null)?.tenant_id
      const found = await findGuestsByPhone(supabase, tenantId, key)
      // A enquiry linked to a guest whose number has since changed still shows that guest.
      if (linkedGuestId && !found.some((c) => c.id === linkedGuestId)) {
        const { data: linked } = await supabase
          .from('guests')
          .select('id, name, phone, created_at')
          .eq('id', linkedGuestId)
          .eq('tenant_id', tenantId)
          .maybeSingle()
        if (linked) found.unshift(linked as GuestCandidate)
      }
      return found
    }
  }, [key, linkedGuestId])

  const loading = !!key && loadedKey !== key
  const list = loading ? [] : candidates
  const auto =
    (linkedGuestId && list.some((c) => c.id === linkedGuestId) && linkedGuestId) ||
    chooseGuestMatch(list, phone, name)?.id ||
    ''
  const value: GuestChoiceValue = picked ?? auto

  return {
    candidates: list,
    loading,
    value,
    setValue: setPicked,
    /** False while looking up, or while guests share the number and none is chosen. */
    ready: !loading && (list.length === 0 || value !== ''),
    /** What to pass to bookStayForLead as opts.guest. */
    bookingGuest:
      list.length === 0 || value === '' ? undefined : value === 'new' ? ('new' as const) : { id: value },
  }
}

function sinceLabel(createdAt: string | null | undefined): string {
  if (!createdAt) return ''
  try {
    return ` · since ${format(parseDbDate(createdAt), 'MMM yyyy')}`
  } catch {
    return ''
  }
}

export function GuestRecordChoice({
  choice,
  className,
}: {
  choice: ReturnType<typeof useGuestChoice>
  className?: string
}) {
  if (choice.loading) {
    return <p className={`text-xs text-gray-500 ${className ?? ''}`}>Checking for existing guests with this number…</p>
  }
  if (choice.candidates.length === 0) return null

  const count = choice.candidates.length
  return (
    <div className={className}>
      <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-gray-700">
        <UserRound className="h-3.5 w-3.5 text-sky-600" />
        {count === 1 ? 'A guest already has this number' : `${count} guests already have this number`} — which record is this? *
      </label>
      <select
        value={choice.value}
        onChange={(e) => choice.setValue(e.target.value)}
        required
        className={`w-full rounded-lg border bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500 ${
          choice.value === '' ? 'border-amber-400' : 'border-gray-300'
        }`}
      >
        <option value="" disabled>
          Choose the guest record…
        </option>
        {choice.candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {(c.name || 'Unnamed').trim()} · {c.phone ? formatIndianPhone(c.phone) : 'no number'}
            {sinceLabel(c.created_at)}
          </option>
        ))}
        <option value="new">New guest record</option>
      </select>
    </div>
  )
}
