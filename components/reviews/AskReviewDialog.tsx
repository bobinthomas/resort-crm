'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { AlertTriangle, Loader2, MessageCircle, Search, UserPlus, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { phoneKey } from '@/lib/guest-match'
import { displayName, formatIndianPhone } from '@/lib/utils'
import { useReviewRequests } from '@/hooks/useReviewRequests'
import {
  MESSAGE_MAX_LENGTH,
  currentRequestFor,
  draftReviewMessage,
  isOpenState,
  shortReviewDate,
  type ReviewRequestView,
} from '@/lib/review-requests'
import { announceReviewsChanged, openWhatsAppAfter, patchReviewRequest } from '@/lib/review-client'

export type AskGuest = { id: string; name: string; phone: string }

type Props = {
  onClose: () => void
  /** Prefilled guest (from a row, profile or stay). Without it the window searches. */
  guest?: AskGuest | null
  stayId?: string | null
  /** Open in nudge mode for this request. */
  nudgeRequest?: ReviewRequestView | null
}

/** Search text safe for the shim's `.or()` clause, which splits on commas and dots. */
function cleanSearch(q: string) {
  return q.replace(/[,.%()_\\]/g, ' ').trim()
}

export function AskReviewDialog({ onClose, guest: initialGuest = null, stayId = null, nudgeRequest = null }: Props) {
  const [guest, setGuest] = useState<AskGuest | null>(initialGuest)
  const [search, setSearch] = useState('')
  const [results, setResults] = useState<AskGuest[]>([])
  const [searching, setSearching] = useState(false)
  const [searched, setSearched] = useState(false)
  const [quickName, setQuickName] = useState('')
  const [quickPhone, setQuickPhone] = useState('')
  const [message, setMessage] = useState('')
  const [messageTouched, setMessageTouched] = useState(false)
  const [askAgain, setAskAgain] = useState(false)
  const [sending, setSending] = useState(false)

  const { settings, byGuest, isLoading } = useReviewRequests(guest ? [guest.id] : [])
  const guestRequests = guest ? byGuest.get(guest.id) ?? [] : []
  const current = nudgeRequest ?? currentRequestFor(guestRequests)
  const mode: 'nudge' | 'ask' = nudgeRequest || current?.state === 'nudge_due' ? 'nudge' : 'ask'
  const isQuickAdd = !guest && searched && results.length === 0 && search.trim().length > 0

  // Fill the message from the clinic's template once we know who and which mode.
  const draftName = guest?.name ?? quickName
  const template = settings ? (mode === 'nudge' ? settings.nudgeTemplate : settings.requestTemplate) : ''
  useEffect(() => {
    if (!settings || messageTouched) return
    setMessage(draftReviewMessage(template, draftName || 'there', settings.tenantName))
  }, [settings, template, draftName, messageTouched])

  // Guest search: name, or the last ten digits of a phone (phoneKey).
  useEffect(() => {
    if (guest) return
    const q = cleanSearch(search)
    if (q.length < 2) {
      setResults([])
      setSearched(false)
      return
    }
    const digits = q.replace(/\D/g, '')
    const isPhone = digits.length >= 4 && digits.length === q.replace(/[\s+-]/g, '').length
    const handle = setTimeout(async () => {
      setSearching(true)
      const supabase = createClient()
      const clause = isPhone ? `phone.like.%${digits.slice(-4)}%` : `name.like.%${q}%`
      const { data } = await supabase.from('guests').select('id, name, phone').or(clause).limit(50)
      let rows = (data ?? []) as AskGuest[]
      if (isPhone) {
        const key = phoneKey(digits)
        rows = rows.filter((r) => (key ? phoneKey(r.phone) === key : String(r.phone ?? '').replace(/\D/g, '').includes(digits)))
      }
      setResults(rows.slice(0, 8))
      setSearching(false)
      setSearched(true)
      if (isPhone) setQuickPhone(digits.slice(-10))
    }, 250)
    return () => clearTimeout(handle)
  }, [search, guest])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const blocked = useMemo(() => {
    if (mode === 'nudge') return null
    if (!current) return null
    if (current.state === 'reviewed') return `Reviewed ${shortReviewDate(current.reviewed_at)}. No new ask needed.`
    if (isOpenState(current.state)) return `Asked ${shortReviewDate(current.asked_at)}. Waiting for a review.`
    return null
  }, [current, mode])
  const needsAskAgain = mode === 'ask' && current?.state === 'no_review'

  const canSend =
    !!settings?.hasReviewLink &&
    settings.enabled &&
    !sending &&
    !isLoading &&
    !blocked &&
    (!needsAskAgain || askAgain) &&
    message.trim().length > 0 &&
    message.length <= MESSAGE_MAX_LENGTH &&
    (guest || (isQuickAdd && quickName.trim() && quickPhone.trim()))

  async function send() {
    if (!canSend) return
    setSending(true)
    try {
      if (mode === 'nudge' && current) {
        const result = await openWhatsAppAfter(() => patchReviewRequest(current.id, 'nudge', { message }))
        toast.success('Nudge logged', {
          duration: 10000,
          action: {
            label: 'Undo',
            onClick: () =>
              void patchReviewRequest(result.request.id, 'undo_nudge')
                .then(() => toast.success('Nudge undone'))
                .catch((e) => toast.error(e.message)),
          },
        })
      } else {
        const result = await openWhatsAppAfter(async () => {
          const res = await fetch('/api/review-requests', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...(guest ? { guestId: guest.id } : { newGuest: { name: quickName.trim(), phone: quickPhone.trim() } }),
              stayId,
              message,
              confirmAskAgain: askAgain,
            }),
          })
          const j = await res.json().catch(() => ({}))
          if (!res.ok) throw new Error(j.error || 'Could not log the request')
          return j as { request: ReviewRequestView; whatsappUrl: string }
        })
        announceReviewsChanged()
        toast.success('Request logged', {
          duration: 10000,
          action: {
            label: 'Undo',
            onClick: () =>
              void patchReviewRequest(result.request.id, 'cancel')
                .then(() => toast.success('Request cancelled'))
                .catch((e) => toast.error(e.message)),
          },
        })
      }
      onClose()
    } catch (e: any) {
      toast.error(e.message || 'Something went wrong')
      announceReviewsChanged()
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal
        aria-label={mode === 'nudge' ? 'Send review nudge' : 'Ask for a review'}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold text-ink">{mode === 'nudge' ? 'Send a review nudge' : 'Ask for a Google review'}</h2>
          <button type="button" onClick={onClose} className="rounded-md p-1 text-ink-3 hover:bg-line-2" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Guest */}
        <div className="mt-4">
          <label className="block text-xs font-medium text-ink-2">Guest</label>
          {guest ? (
            <div className="mt-1.5 flex items-center justify-between rounded-control border border-line px-3 py-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-medium text-ink">{displayName(guest.name)}</div>
                <div className="font-mono text-xs text-ink-3">{formatIndianPhone(guest.phone)}</div>
              </div>
              {!initialGuest && !nudgeRequest ? (
                <button
                  type="button"
                  onClick={() => {
                    setGuest(null)
                    setMessageTouched(false)
                    setAskAgain(false)
                  }}
                  className="text-xs font-medium text-brand hover:underline"
                >
                  Change
                </button>
              ) : null}
            </div>
          ) : (
            <>
              <div className="relative mt-1.5">
                <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-3" />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search by name or phone"
                  className="w-full rounded-control border border-line py-2 pl-9 pr-3 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                />
                {searching ? <Loader2 className="absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-ink-3" /> : null}
              </div>
              {results.length > 0 ? (
                <ul className="mt-1.5 divide-y divide-line-2 rounded-control border border-line">
                  {results.map((r) => (
                    <li key={r.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setGuest(r)
                          setMessageTouched(false)
                        }}
                        className="flex w-full items-center justify-between px-3 py-2 text-left hover:bg-line-2"
                      >
                        <span className="truncate text-sm text-ink">{displayName(r.name)}</span>
                        <span className="ml-3 shrink-0 font-mono text-xs text-ink-3">{formatIndianPhone(r.phone)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
              {isQuickAdd ? (
                <div className="mt-2 space-y-2 rounded-control border border-dashed border-line p-3">
                  <p className="flex items-center gap-1.5 text-xs text-ink-2">
                    <UserPlus className="h-3.5 w-3.5" />
                    No guest with this {/^\D*$/.test(search) ? 'name' : 'number'}. Add them to send.
                  </p>
                  <input
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Full name"
                    aria-label="Full name"
                    className="w-full rounded-control border border-line px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <input
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="10-digit mobile"
                    aria-label="Phone"
                    inputMode="tel"
                    className="w-full rounded-control border border-line px-3 py-1.5 font-mono text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                  <p className="text-[11px] text-ink-3">Saved as a new guest, source Walk-in</p>
                </div>
              ) : null}
            </>
          )}
        </div>

        {/* Existing request state */}
        {guest && isLoading ? <p className="mt-3 text-xs text-ink-3">Checking earlier requests…</p> : null}
        {blocked ? (
          <p className="mt-3 rounded-control bg-line-2 px-3 py-2 text-sm text-ink-2">{blocked}</p>
        ) : null}
        {mode === 'nudge' && current ? (
          <p className="mt-3 rounded-control bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Asked {shortReviewDate(current.asked_at)} · {current.first_opened_at ? `Opened link ${shortReviewDate(current.first_opened_at)}` : 'Not opened'}. One nudge per request.
          </p>
        ) : null}
        {needsAskAgain && current ? (
          <div className="mt-3 rounded-control border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            <p className="flex items-center gap-1.5 font-medium">
              <AlertTriangle className="h-3.5 w-3.5" />
              Asked {shortReviewDate(current.asked_at)}, closed with no review
            </p>
            <label className="mt-1.5 flex items-center gap-2">
              <input type="checkbox" checked={askAgain} onChange={(e) => setAskAgain(e.target.checked)} />
              Ask again
            </label>
          </div>
        ) : null}

        {/* Message */}
        {!blocked ? (
          <div className="mt-4">
            <label htmlFor="review-message" className="block text-xs font-medium text-ink-2">
              Message
            </label>
            <textarea
              id="review-message"
              value={message}
              onChange={(e) => {
                setMessage(e.target.value)
                setMessageTouched(true)
              }}
              rows={5}
              maxLength={MESSAGE_MAX_LENGTH}
              className="mt-1.5 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <p className="mt-1 flex justify-between text-[11px] text-ink-3">
              <span>{'{review_link}'} becomes the tracked link when you send. It’s added automatically if removed.</span>
              <span className="ml-2 shrink-0">
                {message.length}/{MESSAGE_MAX_LENGTH}
              </span>
            </p>
          </div>
        ) : null}

        {/* Buttons */}
        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-control border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-line-2"
          >
            Cancel
          </button>
          {settings && (!settings.hasReviewLink || !settings.enabled) ? (
            <p className="text-xs text-ink-2">
              {settings.enabled ? 'Add your Google review link in ' : 'Review requests are off in '}
              <Link href="/settings/reviews" className="font-medium text-brand hover:underline" onClick={onClose}>
                Settings → Reviews
              </Link>
            </p>
          ) : !blocked ? (
            <button
              type="button"
              disabled={!canSend}
              onClick={() => void send()}
              className="inline-flex items-center gap-1.5 rounded-control bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
            >
              <MessageCircle className="h-4 w-4" />
              {sending ? 'Opening…' : 'Open WhatsApp'}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}
