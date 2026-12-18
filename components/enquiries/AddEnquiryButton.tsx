'use client'

import { useEffect, useState, type ButtonHTMLAttributes } from 'react'
import { CalendarPlus, Plus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { ENQUIRY_SOURCES, ENQUIRY_STATUS_LABELS, validateEnquiryPhone } from '@/lib/utils'
import { tenantDateOf, tenantTimeOf, addDaysToDateStr, enquiryDateInputToIso } from '@/lib/date-range'
import { useRoomsPackages } from '@/hooks/useRoomsPackages'
import { bookStayForEnquiry } from '@/lib/enquiry-actions'
import { EnquiryDateFields } from './EnquiryDateFields'
import { EnquiryPhoneField } from './EnquiryPhoneField'
import { GuestRecordChoice, useGuestChoice } from './GuestRecordChoice'
import type { EnquirySource, EnquiryStatus } from '@/types'

type DuplicateEnquiry = { id: string; guest_name: string; status: EnquiryStatus }

const initialForm = {
  guest_name: '',
  phone: '',
  source: 'WOM' as EnquirySource,
  room_or_package_interest: '',
  notes: '',
}

export function AddEnquiryButton({
  className,
  open: openProp,
  onOpenChange,
  hideTrigger,
  ...rest
}: {
  className?: string
  /** Controlled open state — omit to let the button manage its own modal. */
  open?: boolean
  onOpenChange?: (open: boolean) => void
  /** Render only the modal, no visible trigger button (for use from a dropdown/menu). */
  hideTrigger?: boolean
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const [internalOpen, setInternalOpen] = useState(false)
  const isControlled = openProp !== undefined
  const open = isControlled ? openProp : internalOpen
  const setOpen = (value: boolean) => {
    if (!isControlled) setInternalOpen(value)
    onOpenChange?.(value)
  }
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState(initialForm)
  // When the enquiry came in — now, unless staff are entering an older enquiry.
  const [enquiryDate, setEnquiryDate] = useState(() => tenantDateOf())
  const [enquiryTime, setEnquiryTime] = useState(() => tenantTimeOf(Date.now()))
  // Some enquiries come in without a number (walk-ins, word of mouth).
  const [noNumber, setNoNumber] = useState(false)
  const [phoneError, setPhoneError] = useState<string | null>(null)
  const router = useRouter()
  const packages = useRoomsPackages(open)

  // Guest is ready to book a stay in the same step.
  const [bookNow, setBookNow] = useState(false)
  const [checkInDate, setCheckInDate] = useState('')
  const [checkOutDate, setCheckOutDate] = useState('')
  const [partySize, setPartySize] = useState('')
  const [stayNotes, setStayNotes] = useState('')
  const guestChoice = useGuestChoice({
    enabled: open && bookNow && !noNumber,
    phone: form.phone,
    name: form.guest_name,
  })

  // Set once a matching enquiry is found; a second submit then goes through.
  const [duplicate, setDuplicate] = useState<DuplicateEnquiry | null>(null)

  // Re-default to the current date and time on every open.
  useEffect(() => {
    if (!open) return
    const now = Date.now()
    setEnquiryDate(tenantDateOf(now))
    setEnquiryTime(tenantTimeOf(now))
  }, [open])

  useEffect(() => {
    if (!bookNow || checkInDate) return
    const today = tenantDateOf()
    setCheckInDate(today)
    setCheckOutDate(addDaysToDateStr(today, 1))
  }, [bookNow, checkInDate])

  function set<K extends keyof typeof initialForm>(key: K, value: (typeof initialForm)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()

    const phoneCheck = validateEnquiryPhone(form.phone, noNumber)
    if ('error' in phoneCheck) {
      setPhoneError(phoneCheck.error)
      toast.error(phoneCheck.error)
      return
    }
    const guestName = form.guest_name.trim()
    if (!guestName && noNumber) {
      toast.error('Enter a name or a phone number — an enquiry needs at least one')
      return
    }

    if (bookNow) {
      if (!guestName) {
        toast.error('Enter the guest name to book a stay')
        return
      }
      if (!checkInDate || !checkOutDate) {
        toast.error('Pick the check-in and check-out dates')
        return
      }
      if (checkOutDate <= checkInDate) {
        toast.error('Check-out must be after check-in')
        return
      }
      if (guestChoice.loading) {
        toast.error('Still checking for existing guests — try again in a moment')
        return
      }
      if (!guestChoice.ready) {
        toast.error('Choose which guest record this booking is for')
        return
      }
    }

    const receivedAt = enquiryDateInputToIso(enquiryDate, enquiryTime)
    if ('error' in receivedAt) {
      toast.error(receivedAt.error)
      return
    }

    setLoading(true)

    const supabase = createClient()
    const { data: profile } = await supabase.from('profiles').select('tenant_id').single()

    const phone = phoneCheck.phone
    const lastTen = phone.replace(/\D/g, '').slice(-10)

    // Duplicate check on the trailing 10 digits; second submit goes through
    // (family members often share a number).
    if (!duplicate && lastTen.length === 10) {
      const { data: candidates } = await supabase
        .from('enquiries')
        .select('id, guest_name, status, phone')
        .eq('tenant_id', profile?.tenant_id)
        .or(`phone.like.%${lastTen.slice(-4)}`)
        .limit(50)

      const match = (Array.isArray(candidates) ? candidates : []).find(
        (l: { phone?: string }) => String(l.phone ?? '').replace(/\D/g, '').slice(-10) === lastTen
      )

      if (match) {
        setDuplicate(match as DuplicateEnquiry)
        toast.error(`${match.guest_name} is already in the pipeline with this number`)
        setLoading(false)
        return
      }
    }

    const party = Number.parseInt(partySize, 10)

    const { data: created, error } = await supabase
      .from('enquiries')
      .insert({
        ...form,
        guest_name: guestName,
        phone,
        received_at: receivedAt.iso,
        tenant_id: profile?.tenant_id,
        status: 'new',
        ...(bookNow
          ? {
              check_in_date: checkInDate,
              check_out_date: checkOutDate,
              party_size: Number.isFinite(party) && party > 0 ? party : null,
            }
          : {}),
      })
      .select('id')
      .single()

    if (error || !created) {
      toast.error('Failed to add enquiry')
      setLoading(false)
      return
    }

    if (bookNow) {
      const result = await bookStayForEnquiry(
        {
          id: created.id,
          guest_name: guestName,
          phone,
          source: form.source,
          notes: form.notes,
          room_or_package_interest: form.room_or_package_interest,
        },
        profile?.tenant_id,
        {
          checkInDate,
          checkOutDate,
          roomPackage: form.room_or_package_interest || null,
          notes: stayNotes || undefined,
          partySize: Number.isFinite(party) && party > 0 ? party : null,
        },
        { guest: guestChoice.bookingGuest, guestName }
      )
      if (!result.ok) {
        toast.error(`Enquiry added, but ${result.error.toLowerCase()}. Convert it from the Enquiries list.`)
      } else {
        toast.success(`Stay booked for ${guestName} — enquiry converted`, {
          action: { label: 'View', onClick: () => router.push('/stays') },
        })
      }
    } else {
      toast.success(guestName ? `Enquiry added for ${guestName}` : 'Enquiry added')
    }

    setOpen(false)
    setForm(initialForm)
    setNoNumber(false)
    setPhoneError(null)
    setDuplicate(null)
    setBookNow(false)
    setCheckInDate('')
    setCheckOutDate('')
    setPartySize('')
    setStayNotes('')
    router.refresh()
    setLoading(false)
  }

  return (
    <>
      {!hideTrigger && (
        <button
          {...rest}
          type="button"
          data-shortcut="new-enquiry"
          onClick={() => setOpen(true)}
          className={className ?? 'flex items-center gap-2 bg-brand text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-deep transition-colors'}
        >
          <Plus className="w-4 h-4" />
          Add Enquiry
        </button>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4 text-left">
          <form
            onSubmit={handleSubmit}
            className="flex w-full max-w-2xl max-h-[calc(100vh-2rem)] flex-col rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between px-6 pt-5 pb-3">
              <h2 className="text-lg font-semibold text-gray-900">Add New Enquiry</h2>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-2">
              <div className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Guest Name</label>
                  <input
                    type="text"
                    value={form.guest_name}
                    onChange={(e) => set('guest_name', e.target.value)}
                    placeholder="Priya Sharma (optional)"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Phone</label>
                  <EnquiryPhoneField
                    compact
                    value={form.phone}
                    noNumber={noNumber}
                    error={phoneError}
                    onChange={(value) => {
                      set('phone', value)
                      setPhoneError(null)
                      setDuplicate(null)
                    }}
                    onNoNumberChange={(value) => {
                      setNoNumber(value)
                      setPhoneError(null)
                      setDuplicate(null)
                    }}
                  />
                </div>

                {duplicate && !noNumber && (
                  <p className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                    <span className="font-semibold">{duplicate.guest_name}</span> is already in the pipeline with this number
                    {ENQUIRY_STATUS_LABELS[duplicate.status] ? ` (${ENQUIRY_STATUS_LABELS[duplicate.status]})` : ''}. Submit again
                    to add this enquiry anyway — family members often share a number.
                  </p>
                )}

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Enquiry came in on *</label>
                  <EnquiryDateFields
                    date={enquiryDate}
                    time={enquiryTime}
                    onDateChange={setEnquiryDate}
                    onTimeChange={setEnquiryTime}
                    inputClassName="border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Source *</label>
                  <select
                    value={form.source}
                    onChange={(e) => set('source', e.target.value as EnquirySource)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    {ENQUIRY_SOURCES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Room / Package Interest *</label>
                  <select
                    value={form.room_or_package_interest}
                    onChange={(e) => set('room_or_package_interest', e.target.value)}
                    required
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="" disabled>
                      Select a room or package…
                    </option>
                    {packages.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                  <input
                    type="text"
                    value={form.notes}
                    onChange={(e) => set('notes', e.target.value)}
                    placeholder="Dates, occasion, preferences…"
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>

                <div
                  className={`sm:col-span-2 rounded-lg border p-3 transition-colors ${
                    bookNow ? 'border-emerald-300 bg-emerald-50/60' : 'border-gray-200'
                  }`}
                >
                  <label className="flex cursor-pointer items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={bookNow}
                      onChange={(e) => setBookNow(e.target.checked)}
                      className="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <CalendarPlus className="h-4 w-4 text-emerald-600" />
                    <span className="text-sm font-medium text-gray-800">Ready to book a stay? Book it now</span>
                  </label>

                  {bookNow && (
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Check-in date *</label>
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
                          className="w-full border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Check-out date *</label>
                        <input
                          type="date"
                          value={checkOutDate}
                          min={checkInDate ? addDaysToDateStr(checkInDate, 1) : undefined}
                          onChange={(e) => setCheckOutDate(e.target.value)}
                          required
                          className="w-full border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Party size</label>
                        <input
                          type="number"
                          min={1}
                          max={50}
                          value={partySize}
                          onChange={(e) => setPartySize(e.target.value)}
                          placeholder="2"
                          className="w-full border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-gray-700 mb-1">Stay notes</label>
                        <input
                          type="text"
                          value={stayNotes}
                          onChange={(e) => setStayNotes(e.target.value)}
                          placeholder="Occasion, room request, arrival time…"
                          className="w-full border border-gray-300 bg-white rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <GuestRecordChoice choice={guestChoice} className="sm:col-span-2" />
                      <p className="sm:col-span-2 text-xs text-emerald-800">
                        The enquiry will be marked converted and the stay added to Stays.
                      </p>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="flex gap-3 border-t border-gray-100 px-6 py-4">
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
                className={`flex-1 rounded-lg py-2 text-sm font-medium text-white disabled:opacity-50 transition-colors ${
                  duplicate
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : bookNow
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-brand hover:bg-brand-deep'
                }`}
              >
                {loading
                  ? bookNow ? 'Booking…' : 'Adding…'
                  : duplicate
                    ? 'Add anyway'
                    : bookNow
                      ? 'Add & Book'
                      : 'Add Enquiry'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
