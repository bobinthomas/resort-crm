'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { formatIndianPhone, hasPhone, titleCaseName } from '@/lib/utils'
import { deleteLead } from '@/lib/enquiry-actions'
import type { Enquiry } from '@/types'

const DELETE_REASONS = [
  'Duplicate enquiry',
  'Test / spam entry',
  'Entered by mistake',
  'Not a guest enquiry',
  'Other',
]

/** Permanently delete a enquiry after asking why; the server keeps the reason and a copy of the enquiry. */
export function DeleteEnquiryModal({
  enquiry,
  open,
  onOpenChange,
  onSuccess,
}: {
  enquiry: Enquiry
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess?: () => void
}) {
  const [reason, setReason] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!open) return
    setReason('')
    setCustomReason('')
  }, [open])

  if (!open) return null

  const name = titleCaseName(enquiry.guest_name) || 'Unnamed enquiry'

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const finalReason = reason === 'Other' ? customReason.trim() : reason
    if (!finalReason) {
      toast.error('Please give a reason for deleting')
      return
    }

    setDeleting(true)
    const result = await deleteLead(enquiry, finalReason)
    setDeleting(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Enquiry deleted')
    onOpenChange(false)
    onSuccess?.()
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={(e) => e.stopPropagation()}>
      <div className="w-full max-w-sm space-y-4 rounded-xl bg-white p-5 shadow-xl" role="alertdialog" aria-modal aria-label="Delete enquiry">
        <div className="flex items-center justify-between border-b pb-2">
          <h3 className="text-sm font-bold text-gray-900">Delete Enquiry</h3>
          <button type="button" onClick={() => onOpenChange(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-3 text-sm">
          <p className="text-gray-600">
            Delete <span className="font-semibold text-gray-900">{name}</span>
            {hasPhone(enquiry.phone) ? ` (${formatIndianPhone(enquiry.phone)})` : ''}? The enquiry and its timeline will be
            removed from the CRM. This can&apos;t be undone.
          </p>

          <select
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-label="Reason for deleting"
            className="w-full rounded-lg border border-gray-200 p-2 text-sm focus:ring-2 focus:ring-red-500"
          >
            <option value="">-- Select a reason --</option>
            {DELETE_REASONS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>

          {reason === 'Other' && (
            <input
              type="text"
              placeholder="Describe the reason…"
              value={customReason}
              onChange={(e) => setCustomReason(e.target.value)}
              aria-label="Custom reason"
              className="w-full rounded-lg border border-gray-200 p-2 text-sm focus:ring-2 focus:ring-red-500"
            />
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={deleting}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
            >
              {deleting ? 'Deleting…' : 'Delete enquiry'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
