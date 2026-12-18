'use client'

import { useEffect, useState } from 'react'
import { CalendarPlus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { addDaysToDateStr, tenantDateOf } from '@/lib/date-range'
import { hasPhone } from '@/lib/utils'
import { bookStayForEnquiry } from '@/lib/enquiry-actions'
import { isMissingName } from '@/lib/guest-match'
import { GuestRecordChoice, useGuestChoice } from './GuestRecordChoice'
import { useRoomsPackages } from '@/hooks/useRoomsPackages'
import type { Enquiry } from '@/types'

/** Convert an enquiry into a guest + confirmed stay for the chosen date range. */
export function ConvertEnquiryModal({
  enquiry,
  onSuccess,
  open: openProp,
  onOpenChange,
  hideTrigger,
  onStatusOnly,
}: {
  enquiry: Enquiry
  onSuccess?: (result: { guestId: string; packageName: string | null }) => void
  /** Controlled open state — omit to let the icon manage its own modal. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Render only the modal, no visible trigger. */
  hideTrigger?: boolean
  /** Offer "change status without booking". */
  onStatusOnly?: () => void
}) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = openProp !== undefined
  const open = isControlled ? openProp : internalOpen
  const setOpen = (value: boolean) => {
    if (!isControlled) setInternalOpen(value)
    onOpenChange?.(value)
  }
  const [loading, setLoading] = useState(false)
  const [checkInDate, setCheckInDate] = useState('')
  const [checkOutDate, setCheckOutDate] = useState('')
  const [partySize, setPartySize] = useState('')
  const [notes, setNotes] = useState('')
  const [packageName, setPackageName] = useState('')
  const packages = useRoomsPackages(open)
  // Enquiries that came in without a real name get one here before a guest record is made.
  const [guestName, setGuestName] = useState('')
  const router = useRouter()
  const enquiryHasNoName = isMissingName(enquiry.guest_name)

  const guestChoice = useGuestChoice({
    enabled: open && hasPhone(enquiry.phone),
    phone: enquiry.phone,
    name: enquiryHasNoName ? guestName : enquiry.guest_name,
    linkedGuestId: enquiry.converted_guest_id,
  })
  const askForName =
    enquiryHasNoName &&
    !guestChoice.loading &&
    (guestChoice.candidates.length === 0 || guestChoice.value === 'new')

  useEffect(() => {
    if (!open) return
    const today = tenantDateOf()
    const checkIn = enquiry.check_in_date || today
    const checkOut =
      enquiry.check_out_date && enquiry.check_out_date > checkIn ? enquiry.check_out_date : addDaysToDateStr(checkIn, 1)
    setCheckInDate(checkIn)
    setCheckOutDate(checkOut)
    setPartySize(enquiry.party_size ? String(enquiry.party_size) : '')
    setNotes('')
    setGuestName('')
    setPackageName(enquiry.room_or_package_interest || '')
  }, [open, enquiry])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (guestChoice.loading) {
      toast.error('Still checking for existing guests — try again in a moment')
      return
    }
    if (!guestChoice.ready) {
      toast.error('Choose which guest record this booking is for')
      return
    }
    if (askForName && !guestName.trim()) {
      toast.error("Enter the guest's name")
      return
    }
    if (!checkInDate || !checkOutDate || checkOutDate <= checkInDate) {
      toast.error('Pick a valid check-in and check-out date')
      return
    }
    setLoading(true)

    try {
      const { data: profile } = await createClient()
        .from('profiles')
        .select('tenant_id')
        .single()

      const party = Number.parseInt(partySize, 10)
      const result = await bookStayForEnquiry(
        { ...enquiry, room_or_package_interest: packageName || enquiry.room_or_package_interest },
        profile?.tenant_id,
        {
          checkInDate,
          checkOutDate,
          roomPackage: packageName || null,
          notes: notes || undefined,
          partySize: Number.isFinite(party) && party > 0 ? party : null,
        },
        {
          guest: guestChoice.bookingGuest,
          guestName: askForName ? guestName : undefined,
          enquiryStatus: 'converted',
        }
      )
      if (!result.ok) {
        toast.error(result.error)
        return
      }

      toast.success('Stay booked & enquiry converted!')
      setOpen(false)
      onSuccess?.({ guestId: result.guestId, packageName: packageName || enquiry.room_or_package_interest || null })
      router.refresh()
    } catch {
      toast.error('Something went wrong')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      {!hideTrigger && (
        <button
          onClick={() => setOpen(true)}
          title="Convert to stay"
          className="text-brand hover:text-brand-deep transition-colors"
        >
          <CalendarPlus className="w-4 h-4" />
        </button>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-1">
              <h2 className="text-lg font-semibold text-gray-900">Convert to Stay</h2>
              <button onClick={() => setOpen(false)} className="text-gray-400 hover:text-gray-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-gray-500 mb-4">
              {enquiry.guest_name || 'Unnamed enquiry'} · {hasPhone(enquiry.phone) ? enquiry.phone : 'No phone number'}
            </p>

            <form onSubmit={handleSubmit} className="space-y-4">
              <GuestRecordChoice choice={guestChoice} />

              {askForName && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Guest name *</label>
                  <input
                    type="text"
                    value={guestName}
                    onChange={(e) => setGuestName(e.target.value)}
                    required
                    placeholder="This enquiry came in without a name"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Check-in *</label>
                  <input
                    type="date"
                    value={checkInDate}
                    onChange={(e) => {
                      setCheckInDate(e.target.value)
                      if (e.target.value && checkOutDate <= e.target.value) {
                        setCheckOutDate(addDaysToDateStr(e.target.value, 1))
                      }
                    }}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Check-out *</label>
                  <input
                    type="date"
                    value={checkOutDate}
                    min={checkInDate ? addDaysToDateStr(checkInDate, 1) : undefined}
                    onChange={(e) => setCheckOutDate(e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Room / Package</label>
                  <select
                    value={packageName}
                    onChange={(e) => setPackageName(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="">Select…</option>
                    {packageName && !packages.includes(packageName) ? <option value={packageName}>{packageName}</option> : null}
                    {packages.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Party size</label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={partySize}
                    onChange={(e) => setPartySize(e.target.value)}
                    placeholder="2"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={2}
                  placeholder="Occasion, room request, arrival time…"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand resize-none"
                />
              </div>

              <div className="flex gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex-1 border border-gray-300 rounded-lg py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-brand text-white rounded-lg py-2 text-sm font-medium hover:bg-brand-deep disabled:opacity-50 transition-colors"
                >
                  {loading ? 'Booking…' : 'Book & Convert'}
                </button>
              </div>
              {onStatusOnly ? (
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false)
                    onStatusOnly()
                  }}
                  className="w-full text-center text-xs font-medium text-gray-500 hover:text-gray-800 hover:underline"
                >
                  Already booked? Just change the status
                </button>
              ) : null}
            </form>
          </div>
        </div>
      )}
    </>
  )
}
