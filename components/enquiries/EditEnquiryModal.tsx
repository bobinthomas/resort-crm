'use client'

import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { toast } from 'sonner'
import { LEAD_SOURCES, hasPhone, validateLeadPhone } from '@/lib/utils'
import { editLeadDetails } from '@/lib/enquiry-actions'
import { useClinicTreatments } from '@/hooks/useClinicTreatments'
import { EnquiryPhoneField } from './EnquiryPhoneField'
import type { Enquiry, EnquirySource } from '@/types'

const EDIT_REASONS = [
  'Typo / wrong details entered',
  'Guest gave updated details',
  'Wrong source recorded',
  'Room or package interest changed',
  'Other',
]

const fieldClass =
  'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500'

/** Correct a enquiry's name, phone, source or interest — asks why, and logs it on the timeline. */
export function EditEnquiryModal({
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
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [noNumber, setNoNumber] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const [source, setSource] = useState<EnquirySource>(enquiry.source)
  const [interest, setInterest] = useState('')
  const [reason, setReason] = useState('')
  const [customReason, setCustomReason] = useState('')
  const [saving, setSaving] = useState(false)
  const treatments = useClinicTreatments(open)

  useEffect(() => {
    if (!open) return
    setName(enquiry.guest_name ?? '')
    setPhone(hasPhone(enquiry.phone) ? enquiry.phone.replace(/\D/g, '').slice(-10) : '')
    setNoNumber(!hasPhone(enquiry.phone))
    setPhoneError(null)
    setSource(enquiry.source)
    setInterest(enquiry.room_or_package_interest ?? '')
    setReason('')
    setCustomReason('')
  }, [open, enquiry])

  if (!open) return null

  // Keep a value that isn't in the clinic's list (renamed room or package, webhook text) selectable.
  const interestOptions = interest && !treatments.includes(interest) ? [interest, ...treatments] : treatments
  const sourceOptions = LEAD_SOURCES.includes(source) ? LEAD_SOURCES : [source, ...LEAD_SOURCES]

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const phoneCheck = validateLeadPhone(phone, noNumber)
    if ('error' in phoneCheck) {
      setPhoneError(phoneCheck.error)
      return
    }
    const guestName = name.trim()
    if (!guestName && !phoneCheck.phone) {
      toast.error('A enquiry needs at least a name or a phone number')
      return
    }
    const finalReason = reason === 'Other' ? customReason.trim() : reason
    if (!finalReason) {
      toast.error('Please give a reason for the edit')
      return
    }

    // Leave a stored number alone if only its formatting would change.
    const samePhone =
      enquiry.phone.replace(/\D/g, '').slice(-10) === phoneCheck.phone.replace(/\D/g, '').slice(-10)

    setSaving(true)
    const result = await editLeadDetails(
      enquiry,
      {
        guest_name: guestName,
        phone: samePhone ? enquiry.phone : phoneCheck.phone,
        source,
        room_or_package_interest: interest || enquiry.room_or_package_interest,
      },
      finalReason
    )
    setSaving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Enquiry updated')
    onOpenChange(false)
    onSuccess?.()
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" onClick={(e) => e.stopPropagation()}>
      <div
        className="max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-y-auto rounded-xl bg-white p-5 shadow-xl"
        role="dialog"
        aria-modal
        aria-label="Edit enquiry"
      >
        <div className="mb-4 flex items-center justify-between border-b pb-2">
          <h3 className="text-sm font-bold text-gray-900">Edit Enquiry</h3>
          <button type="button" onClick={() => onOpenChange(false)} className="text-gray-400 hover:text-gray-600" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="edit-enquiry-name" className="mb-1 block text-sm font-medium text-gray-700">
              Guest Name
            </label>
            <input
              id="edit-enquiry-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Leave blank if not given"
              className={fieldClass}
            />
          </div>

          <div>
            <span className="mb-1 block text-sm font-medium text-gray-700">Phone</span>
            <EnquiryPhoneField
              value={phone}
              noNumber={noNumber}
              error={phoneError}
              onChange={(value) => {
                setPhone(value)
                setPhoneError(null)
              }}
              onNoNumberChange={(value) => {
                setNoNumber(value)
                setPhoneError(null)
              }}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="edit-enquiry-source" className="mb-1 block text-sm font-medium text-gray-700">
                Source
              </label>
              <select id="edit-enquiry-source" value={source} onChange={(e) => setSource(e.target.value as EnquirySource)} className={fieldClass}>
                {sourceOptions.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="edit-enquiry-interest" className="mb-1 block text-sm font-medium text-gray-700">
                Room / Package Interest
              </label>
              <select id="edit-enquiry-interest" value={interest} onChange={(e) => setInterest(e.target.value)} className={fieldClass}>
                {!interest && (
                  <option value="" disabled>
                    Select a room / package…
                  </option>
                )}
                {interestOptions.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3">
            <label htmlFor="edit-enquiry-reason" className="block text-sm font-medium text-gray-700">
              Reason for edit *
            </label>
            <select id="edit-enquiry-reason" value={reason} onChange={(e) => setReason(e.target.value)} className={`${fieldClass} bg-white`}>
              <option value="">-- Select a reason --</option>
              {EDIT_REASONS.map((r) => (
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
                className={`${fieldClass} bg-white`}
              />
            )}
            <p className="text-xs text-gray-500">The reason and what changed are saved to the enquiry&apos;s timeline.</p>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
            >
              {saving ? 'Saving…' : 'Save changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
