'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { markLeadLost } from '@/lib/enquiry-actions'
import type { Enquiry } from '@/types'

const LOST_REASONS = [
  'Not Interested',
  'Too Expensive / Budget',
  'Location Too Distant',
  'Chosen Competitor Resort',
  'No Response after 3+ calls',
  'Dates Not Suitable',
  'Other',
]

/** Pick why a enquiry was lost, then mark it — used by the enquiry drawer and the Enquiries list ⋯ menu. */
export function MarkLostModal({
  enquiry,
  open,
  onOpenChange,
  onSuccess,
}: {
  enquiry: Enquiry
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: (reason: string) => void
}) {
  const [reason, setReason] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setReason(enquiry.lost_reason && LOST_REASONS.includes(enquiry.lost_reason) ? enquiry.lost_reason : '')
    setCustomReason('')
  }, [open, enquiry.lost_reason])

  if (!open) return null

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const finalReason = reason === 'Other' ? customReason.trim() : reason
    if (!finalReason) {
      toast.error('Please specify a lost reason')
      return
    }

    setSaving(true)
    const result = await markLeadLost(enquiry, finalReason)
    setSaving(false)
    if (!result.ok) {
      toast.error('Failed to mark as lost')
      return
    }
    toast.success('Enquiry marked as lost')
    onOpenChange(false)
    onSuccess?.(finalReason)
  }

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="w-full max-w-sm space-y-4 rounded-xl bg-white p-5 shadow-xl" role="dialog" aria-modal aria-label="Mark enquiry as lost">
        <div className="flex items-center justify-between border-b pb-2">
          <h3 className="text-sm font-bold text-gray-900">Mark Enquiry as Lost</h3>
          <button type="button" onClick={() => onOpenChange(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3 text-xs">
          <p className="text-gray-600">Select the primary reason for marking {enquiry.guest_name} as lost:</p>

          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Lost reason"
            className="w-full rounded-lg border border-gray-200 p-2 text-xs font-medium focus:ring-2 focus:ring-red-500"
          >
            <option value="">-- Select Lost Reason --</option>
            {LOST_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          {reason === 'Other' && (
            <input
              type="text"
              placeholder="Specify custom lost reason…"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              className="w-full rounded-lg border border-gray-200 p-2 text-xs focus:ring-2 focus:ring-red-500"
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              Confirm Mark Lost
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
