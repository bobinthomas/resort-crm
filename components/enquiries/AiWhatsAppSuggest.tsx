'use client'

import { useEffect, useState } from 'react'
import { Sparkles, X } from 'lucide-react'
import { toast } from 'sonner'
import { getWhatsAppUrl } from '@/lib/utils'
import type { Enquiry } from '@/types'

export function AiWhatsAppSuggest({
  enquiry,
  open: openProp,
  onOpenChange,
  hideTrigger,
  onOpenWhatsApp,
}: {
  enquiry: Enquiry
  /** Controlled open state — omit to let the icon manage its own modal. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Render only the modal, no visible trigger (for use from a menu). */
  hideTrigger?: boolean
  /** Called when staff open a draft in WhatsApp, so the touch can be logged. */
  onOpenWhatsApp?: () => void
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = openProp !== undefined
  const open = isControlled ? openProp : internalOpen
  const setOpen = (value: boolean) => {
    if (!isControlled) setInternalOpen(value)
    onOpenChange?.(value)
  }
  const [loading, setLoading] = useState(false)
  const [drafts, setDrafts] = useState<string[]>([])

  // Fetch fresh drafts every time the modal opens, whichever way it was opened.
  useEffect(() => {
    if (!open) return
    let cancelled = false
    setDrafts([])
    setLoading(true)
    ;(async () => {
      try {
        const res = await fetch('/api/ai/whatsapp-suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ enquiryId: enquiry.id }),
        })
        const j = (await res.json().catch(() => ({}))) as { drafts?: string[]; error?: string }
        if (cancelled) return
        if (!res.ok) {
          toast.error(j.error || 'Could not load suggestions')
          setOpen(false)
        } else if (j.drafts?.length) {
          setDrafts(j.drafts)
        } else {
          toast.error('No suggestions returned')
          setOpen(false)
        }
      } catch {
        if (!cancelled) {
          toast.error('Network error')
          setOpen(false)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, enquiry.id])

  if (enquiry.status === 'converted') return null

  return (
    <>
      {!hideTrigger && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          title="AI-suggested WhatsApp drafts (review before sending)"
          className="text-violet-600 hover:text-violet-800"
        >
          <Sparkles className="h-4 w-4" />
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-semibold text-gray-900">Suggested messages</h2>
              <button type="button" onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-amber-900/90">
              AI-generated — always review and edit before sending. You choose when to open WhatsApp.
            </p>
            <p className="mb-4 text-sm text-gray-500">
              {enquiry.guest_name} · {enquiry.phone}
            </p>

            {loading ? (
              <p className="text-sm text-gray-500">Generating…</p>
            ) : (
              <ul className="space-y-3">
                {drafts.map((text, i) => (
                  <li key={i} className="rounded-lg border border-gray-100 bg-gray-50/80 p-3">
                    <p className="text-sm text-gray-800 whitespace-pre-wrap">{text}</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        className="rounded-md border border-gray-200 bg-white px-2 py-1 text-xs font-medium text-gray-700 hover:bg-gray-50"
                        onClick={() => {
                          void navigator.clipboard.writeText(text)
                          toast.success('Copied')
                        }}
                      >
                        Copy
                      </button>
                      <a
                        href={getWhatsAppUrl(enquiry.phone, text)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          if (!onOpenWhatsApp) return
                          setOpen(false)
                          onOpenWhatsApp()
                        }}
                        className="rounded-md bg-green-600 px-2 py-1 text-xs font-medium text-white hover:bg-green-700"
                      >
                        Open in WhatsApp
                      </a>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </>
  )
}
