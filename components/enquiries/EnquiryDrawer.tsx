'use client'

import { useEffect, useRef, useState } from 'react'
import {
  X,
  Phone,
  MessageCircle,
  PhoneForwarded,
  Calendar,
  Clock,
  UserCheck,
  UserX,
  ExternalLink,
  ChevronDown,
  Save,
  Tag,
  Globe,
  Star,
  FileText,
  AlertCircle,
  CalendarClock,
  Pencil,
} from 'lucide-react'
import { formatDistanceToNow, format, addDays } from 'date-fns'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { getWhatsAppUrl, formatIndianPhone, hasPhone, enquiryReceivedAt, parseDbDate, titleCaseName } from '@/lib/utils'
import { tenantDateOf, tenantTimeOf, formatTenantDateTime, enquiryDateInputToIso } from '@/lib/date-range'
import { EnquiryDateFields } from './EnquiryDateFields'
import { enquiryAgeLabel, enquiryAgePillClass, enquiryAgeTier } from '@/lib/enquiry-age'
import { useQuickReplyTemplates } from '@/hooks/useQuickReplyTemplates'
import { EVENT_COLORS, EVENT_LABELS } from '@/lib/enquiry-timeline'
import { EnquiryStatusBadge } from './EnquiryStatusBadge'
import { ConvertEnquiryModal } from './ConvertEnquiryModal'
import { GuestTagsEditor } from '@/components/guests/GuestTagsEditor'
import { MarkLostModal } from './MarkLostModal'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { renderTemplate } from '@/lib/settings'
import type { Enquiry, EnquiryStatus } from '@/types'
import type { EnquiryTimelineEvent, StayRecord } from '@/lib/enquiry-timeline'

interface Stay {
  id: string
  check_in_date: string
  check_out_date: string
  status: string
}

// D1 rows default raw_payload to the string '{}' whether or not the enquiry
// actually came in through a webhook, so a truthiness check alone can't
// tell "no payload" apart from "empty object". Parse and check for keys.
function hasRawPayload(raw: unknown): boolean {
  if (!raw) return false
  if (typeof raw !== 'string') return typeof raw === 'object' && Object.keys(raw).length > 0
  try {
    const parsed = JSON.parse(raw)
    return !!parsed && typeof parsed === 'object' && Object.keys(parsed).length > 0
  } catch {
    return raw.trim().length > 0
  }
}

// ─── Timeline Section Component ───────────────────────────────────────────────

function TimelineSection({ enquiryId }: { enquiryId: string }) {
  const [events, setEvents] = useState<EnquiryTimelineEvent[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/enquiries/${enquiryId}/timeline`)
      .then((r) => r.json())
      .then((d: { events: EnquiryTimelineEvent[] }) => setEvents(d.events ?? []))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [enquiryId])

  if (loading) return <p className="text-xs text-gray-400 py-2">Loading timeline…</p>
  if (events.length === 0) return <p className="text-xs text-gray-400 py-2">No events recorded.</p>

  return (
    <ol className="relative border-l border-gray-200 ml-2 space-y-4">
      {events.map((ev) => (
        <li key={ev.id} className="ml-4">
          <span
            className={`absolute -left-1.5 mt-1 h-3 w-3 rounded-full border-2 border-white ${
              EVENT_COLORS[ev.event_type as keyof typeof EVENT_COLORS] ?? 'bg-sky-400'
            }`}
          />
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-gray-800">
              {EVENT_LABELS[ev.event_type as keyof typeof EVENT_LABELS] ?? ev.event_type.replace(/_/g, ' ')}
            </p>
            <time className="text-[10px] text-gray-400 shrink-0">
              {formatDistanceToNow(parseDbDate(ev.created_at), { addSuffix: true })}
            </time>
          </div>

          {ev.payload && typeof ev.payload === 'object' && Object.keys(ev.payload).length > 0 && (
            <div className="text-[11px] text-gray-600 mt-1 bg-gray-50 p-2 rounded border border-gray-100 space-y-0.5">
              {Object.entries(ev.payload).map(([k, v]) => {
                if (!v || typeof v === 'object') return null
                return (
                  <div key={k} className="break-words">
                    <span className="font-medium text-gray-500">{k.replace(/_/g, ' ')}: </span>
                    <span>{String(v)}</span>
                  </div>
                )
              })}
            </div>
          )}
        </li>
      ))}
    </ol>
  )
}

// ─── Main Enquiry Drawer Component ────────────────────────────────────────────────

interface EnquiryDrawerProps {
  enquiry: Enquiry
  onClose: () => void
}

export function EnquiryDrawer({ enquiry, onClose }: EnquiryDrawerProps) {
  const router = useRouter()
  const { clinicName, templates } = useQuickReplyTemplates()
  const [timelineKey, setTimelineKey] = useState(0)
  const [notes, setNotes] = useState(enquiry.notes || '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [followUpDate, setFollowUpDate] = useState(
    enquiry.follow_up_due_at ? format(new Date(enquiry.follow_up_due_at), "yyyy-MM-dd'T'HH:mm") : ''
  )
  const [savingFollowUp, setSavingFollowUp] = useState(false)

  // Enquiry date (when it came in) — kept locally so an edit shows straight away;
  // the `enquiry` prop is a snapshot taken when the drawer opened.
  const [receivedAt, setReceivedAt] = useState(() => parseDbDate(enquiryReceivedAt(enquiry)).toISOString())
  const [editingLeadDate, setEditingLeadDate] = useState(false)
  const [enquiryDateInput, setLeadDateInput] = useState('')
  const [enquiryTimeInput, setLeadTimeInput] = useState('')
  const [savingLeadDate, setSavingLeadDate] = useState(false)

  // Status management
  const [status, setStatus] = useState<EnquiryStatus>(enquiry.status)
  const [showLostModal, setShowLostModal] = useState(false)
  const [showConvertModal, setShowConvertModal] = useState(false)
  // The guest record this enquiry is linked to; set by booking while the drawer is open.
  const [guestId, setGuestId] = useState<string | null>(enquiry.converted_guest_id ?? null)
  const [guestTags, setGuestTags] = useState<unknown>(null)
  const [treatmentInterest, setTreatmentInterest] = useState<string | null>(enquiry.room_or_package_interest ?? null)
  const [lostReason, setLostReason] = useState(enquiry.lost_reason || '')
  const [updatingStatus, setUpdatingStatus] = useState(false)
  const [logLoading, setLogLoading] = useState(false)

  // Stay info if converted
  const [stay, setStay] = useState<Stay | null>(null)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    if (!guestId) return
    const supabase = createClient()
    supabase
      .from('stays')
      .select('id, check_in_date, check_out_date, status')
      .eq('guest_id', guestId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => setStay(data))
    fetch(`/api/guests/${guestId}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((g) => setGuestTags(Array.isArray(g?.tags) ? g.tags : []))
      .catch(() => {})
  }, [guestId])

  // Update enquiry status
  async function handleStatusChange(newStatus: EnquiryStatus) {
    if (newStatus === 'lost') {
      setShowLostModal(true)
      return
    }

    // "Converted to Guest" has to actually create the guest and stay.
    // Patching the status alone would leave the enquiry labelled converted with no
    // guest record behind it, and nothing would show up in Guests or
    // Stays. The modal flips the status itself once the rows exist.
    if (newStatus === 'converted') {
      setShowConvertModal(true)
      return
    }

    await applyStatus(newStatus)
  }

  async function logStatusChange(oldStatus: EnquiryStatus, newStatus: EnquiryStatus) {
    await fetch(`/api/enquiries/${enquiry.id}/timeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_type: 'status_changed',
        payload: { old_status: oldStatus, new_status: newStatus },
      }),
    })
    setTimelineKey((k) => k + 1)
  }

  // Set the status alone (no booking).
  async function applyStatus(newStatus: EnquiryStatus) {
    setUpdatingStatus(true)
    const supabase = createClient()
    const patch: Record<string, unknown> = { status: newStatus, updated_at: new Date().toISOString() }

    const { error } = await supabase.from('enquiries').update(patch).eq('id', enquiry.id)

    if (error) {
      toast.error('Failed to update status')
    } else {
      setStatus(newStatus)
      await logStatusChange(status, newStatus)
      toast.success(`Status updated to ${newStatus.replace('_', ' ')}`)
      router.refresh()
    }
    setUpdatingStatus(false)
  }

  // Save Notes
  async function handleSaveNotes() {
    setSavingNotes(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('enquiries')
      .update({ notes, updated_at: new Date().toISOString() })
      .eq('id', enquiry.id)

    if (error) {
      toast.error('Failed to save notes')
    } else {
      await fetch(`/api/enquiries/${enquiry.id}/timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'notes_updated',
          payload: { notes },
        }),
      })
      toast.success('Notes saved')
      setTimelineKey((k) => k + 1)
      router.refresh()
    }
    setSavingNotes(false)
  }

  // Save Follow Up Schedule
  async function handleSaveFollowUp(dueDateIso: string) {
    setSavingFollowUp(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('enquiries')
      .update({
        follow_up_due_at: dueDateIso,
        status: status === 'new' ? 'contacted' : status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', enquiry.id)

    if (error) {
      toast.error('Failed to schedule follow-up')
    } else {
      setFollowUpDate(dueDateIso ? format(new Date(dueDateIso), "yyyy-MM-dd'T'HH:mm") : '')
      if (status === 'new') setStatus('contacted')
      await fetch(`/api/enquiries/${enquiry.id}/timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'follow_up_scheduled',
          payload: { follow_up_due_at: dueDateIso },
        }),
      })
      toast.success('Follow-up deadline scheduled')
      setTimelineKey((k) => k + 1)
      router.refresh()
    }
    setSavingFollowUp(false)
  }

  function startEditingLeadDate() {
    setLeadDateInput(tenantDateOf(receivedAt))
    setLeadTimeInput(tenantTimeOf(receivedAt))
    setEditingLeadDate(true)
  }

  async function handleSaveLeadDate() {
    const next = enquiryDateInputToIso(enquiryDateInput, enquiryTimeInput)
    if ('error' in next) {
      toast.error(next.error)
      return
    }

    setSavingLeadDate(true)
    const supabase = createClient()
    const { error } = await supabase
      .from('enquiries')
      .update({ received_at: next.iso, updated_at: new Date().toISOString() })
      .eq('id', enquiry.id)

    if (error) {
      toast.error('Failed to update enquiry date')
    } else {
      await fetch(`/api/enquiries/${enquiry.id}/timeline`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          event_type: 'enquiry_date_changed',
          payload: { from: formatTenantDateTime(receivedAt), to: formatTenantDateTime(next.iso) },
        }),
      })
      setReceivedAt(next.iso)
      setEditingLeadDate(false)
      toast.success('Enquiry date updated')
      setTimelineKey((k) => k + 1)
      router.refresh()
    }
    setSavingLeadDate(false)
  }

  // Log Outbound Touch
  async function logTouch() {
    setLogLoading(true)
    const supabase = createClient()
    await supabase
      .from('enquiries')
      .update({
        last_contacted_at: new Date().toISOString(),
        touch_count: (enquiry.touch_count ?? 0) + 1,
        status: status === 'new' ? 'contacted' : status,
        updated_at: new Date().toISOString(),
      })
      .eq('id', enquiry.id)

    if (status === 'new') setStatus('contacted')

    await fetch(`/api/enquiries/${enquiry.id}/timeline`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ event_type: 'touch_logged' }),
    })

    toast.success('Outbound touch logged')
    setTimelineKey((k) => k + 1)
    router.refresh()
    setLogLoading(false)
  }

  const isOverdue =
    enquiry.follow_up_due_at &&
    parseDbDate(enquiry.follow_up_due_at).getTime() < Date.now() &&
    status !== 'converted' &&
    status !== 'lost'

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden
      />

      {/* Drawer */}
      <div
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl transition-all"
        role="dialog"
        aria-modal
        aria-label={`Enquiry details — ${enquiry.guest_name}`}
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-gray-100 bg-gray-50/50 px-5 py-4">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-gray-900 truncate">{titleCaseName(enquiry.guest_name) || 'Unnamed enquiry'}</h2>
              <EnquiryStatusBadge status={status} />
            </div>
            <p className="text-xs text-gray-500 mt-1 flex items-center gap-2">
              {hasPhone(enquiry.phone) ? (
                <span className="font-mono text-gray-700">{formatIndianPhone(enquiry.phone)}</span>
              ) : (
                <span className="italic text-gray-400">No phone number</span>
              )}
              <span>·</span>
              <span className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-medium text-gray-600">
                {enquiry.source}
              </span>
            </p>

            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${enquiryAgePillClass(enquiryAgeTier(receivedAt))}`}>
                {enquiryAgeLabel(receivedAt)}
              </span>

              {isOverdue && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 animate-pulse">
                  <AlertCircle className="w-3 h-3" />
                  Follow-up Overdue
                </span>
              )}

              <span className="text-[11px] text-gray-400">
                Touches: {enquiry.touch_count ?? 0}
                {enquiry.last_contacted_at
                  ? ` · Last: ${formatDistanceToNow(parseDbDate(enquiry.last_contacted_at), { addSuffix: true })}`
                  : ''}
              </span>
            </div>
          </div>

          <button
            onClick={onClose}
            className="ml-3 shrink-0 rounded-lg p-1.5 text-gray-400 hover:bg-gray-200 hover:text-gray-600 transition-colors"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Quick Action Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-5 py-3 bg-white">
          {hasPhone(enquiry.phone) && (
            <>
              <a
                href={`tel:${enquiry.phone}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-sky-600 transition-colors"
              >
                <Phone className="w-3.5 h-3.5 text-sky-500" />
                Call
              </a>

              {/* The Enquiries list's WhatsApp button sends the default intro in one click;
                  the saved quick replies (Settings → WhatsApp Messages) are picked here. */}
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-green-600 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5 text-green-500" />
                    WhatsApp
                    <ChevronDown className="w-3 h-3 text-gray-400" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="start"
                    sideOffset={6}
                    className="z-[60] w-60 rounded-lg border border-gray-200 bg-white p-1 shadow-lg"
                  >
                    <DropdownMenu.Item asChild>
                      <a
                        href={getWhatsAppUrl(enquiry.phone, `Hi ${enquiry.guest_name}, this is ${clinicName}. How can we assist you today?`)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block rounded-md px-3 py-2 text-xs text-gray-700 outline-none data-[highlighted]:bg-gray-50"
                      >
                        Default intro
                      </a>
                    </DropdownMenu.Item>
                    {templates.map((t) => (
                      <DropdownMenu.Item key={t.id} asChild>
                        <a
                          href={getWhatsAppUrl(enquiry.phone, renderTemplate(t.body, { name: enquiry.guest_name }))}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block rounded-md px-3 py-2 text-xs text-gray-700 outline-none data-[highlighted]:bg-gray-50"
                        >
                          {t.label}
                        </a>
                      </DropdownMenu.Item>
                    ))}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            </>
          )}

          <button
            onClick={() => void logTouch()}
            disabled={logLoading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 transition-colors"
          >
            <PhoneForwarded className="w-3.5 h-3.5 text-amber-500" />
            Log Touch
          </button>

          {/* Always mounted so the status dropdown can open it too; the icon
              itself is hidden once the enquiry is already converted. */}
          <ConvertEnquiryModal
            enquiry={enquiry}
            hideTrigger={status === 'converted'}
            open={showConvertModal}
            onOpenChange={(open) => setShowConvertModal(open)}
            onSuccess={({ guestId: bookedGuestId, packageName }) => {
              if (packageName) setTreatmentInterest(packageName)
              if (status !== 'converted') void logStatusChange(status, 'converted')
              setStatus('converted')
              setGuestId(bookedGuestId)
              router.refresh()
            }}
          />

          {status !== 'lost' && (
            <button
              onClick={() => handleStatusChange('lost')}
              disabled={updatingStatus}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50/50 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
            >
              <UserX className="w-3.5 h-3.5" />
              Mark Lost
            </button>
          )}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">

          {/* Status Selector */}
          <section className="rounded-xl border border-gray-100 bg-gray-50/60 p-3.5">
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-gray-400 mb-1.5">
              Pipeline Status
            </label>
            <div className="flex items-center gap-2">
              <select
                value={status}
                onChange={(e) => handleStatusChange(e.target.value as EnquiryStatus)}
                disabled={updatingStatus}
                className="flex-1 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-medium text-gray-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="new">New</option>
                <option value="contacted">Contacted</option>
                <option value="interested">Interested</option>
                <option value="follow_up">Follow up</option>
                <option value="converted">Converted to guest</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            {lostReason && status === 'lost' && (
              <p className="mt-2 text-xs text-red-600 bg-red-50 p-2 rounded border border-red-100">
                <span className="font-semibold">Reason Lost: </span>{lostReason}
              </p>
            )}
          </section>

          {/* Guest tags live on the linked guest record */}
          {guestId && guestTags !== null ? (
            <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-xs">
              <GuestTagsEditor guestId={guestId} initialTags={guestTags} />
            </div>
          ) : !guestId ? (
            <p className="rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-400">
              Guest tags (VIP, Sensitive Skin…) can be added once an stay is booked and the guest record exists.
            </p>
          ) : null}

          {/* Room / Package Interest & Webhook Metadata */}
          <section className="space-y-3">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              Enquiry Metadata & Attribution
            </h3>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="rounded-lg border border-gray-100 bg-white p-3 shadow-xs">
                <span className="text-gray-400 text-[11px] flex items-center gap-1 font-medium">
                  <Tag className="w-3 h-3 text-sky-500" />
                  Room / Package Interest
                </span>
                <p className={treatmentInterest ? 'font-semibold text-gray-800 mt-1' : 'font-medium text-gray-400 mt-1'}>
                  {treatmentInterest || 'Not specified'}
                </p>
              </div>

              <div className="rounded-lg border border-gray-100 bg-white p-3 shadow-xs">
                <span className="text-gray-400 text-[11px] flex items-center gap-1 font-medium">
                  <Globe className="w-3 h-3 text-emerald-500" />
                  Enquiry Source
                </span>
                <p className="font-semibold text-gray-800 mt-1">{enquiry.source}</p>
              </div>

              <div className="col-span-2 rounded-lg border border-gray-100 bg-white p-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-gray-400 text-[11px] flex items-center gap-1 font-medium">
                    <CalendarClock className="w-3 h-3 text-indigo-500" />
                    Enquiry Date
                  </span>
                  {!editingLeadDate && (
                    <button
                      type="button"
                      onClick={startEditingLeadDate}
                      className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-sky-600 hover:bg-sky-50"
                    >
                      <Pencil className="w-3 h-3" />
                      Edit
                    </button>
                  )}
                </div>

                {editingLeadDate ? (
                  <div className="mt-2 space-y-2">
                    <EnquiryDateFields
                      date={enquiryDateInput}
                      time={enquiryTimeInput}
                      onDateChange={setLeadDateInput}
                      onTimeChange={setLeadTimeInput}
                      inputClassName="rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-sky-500"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingLeadDate(false)}
                        className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs font-medium text-gray-600 hover:bg-gray-50"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleSaveLeadDate()}
                        disabled={savingLeadDate}
                        className="rounded-lg bg-sky-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50"
                      >
                        {savingLeadDate ? 'Saving…' : 'Save'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="font-semibold text-gray-800 mt-1">{formatTenantDateTime(receivedAt)}</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                      Added {formatTenantDateTime(parseDbDate(enquiry.created_at))}
                    </p>
                  </>
                )}
              </div>
            </div>

            {/* First Page Seen & UTMs */}
            {(enquiry.first_page_seen || enquiry.utm_source || enquiry.utm_campaign) && (
              <div className="rounded-lg border border-gray-100 bg-gray-50/70 p-3 text-xs space-y-1.5">
                {enquiry.first_page_seen && (
                  <div>
                    <span className="text-[11px] font-medium text-gray-500">Landing Page:</span>
                    <a
                      href={enquiry.first_page_seen}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-600 hover:underline flex items-center gap-1 truncate mt-0.5"
                    >
                      <span className="truncate">{enquiry.first_page_seen}</span>
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  </div>
                )}

                {(enquiry.utm_source || enquiry.utm_medium || enquiry.utm_campaign) && (
                  <div className="pt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="font-medium text-gray-500">UTMs:</span>
                    {enquiry.utm_source && <span className="bg-sky-100 text-sky-800 px-2 py-0.5 rounded font-mono">src: {enquiry.utm_source}</span>}
                    {enquiry.utm_medium && <span className="bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded font-mono">med: {enquiry.utm_medium}</span>}
                    {enquiry.utm_campaign && <span className="bg-purple-100 text-purple-800 px-2 py-0.5 rounded font-mono">cmp: {enquiry.utm_campaign}</span>}
                  </div>
                )}
              </div>
            )}

            {/* Raw Webhook Payload Collapsible Foldout */}
            {hasRawPayload(enquiry.raw_payload) && (
              <details className="text-xs border border-gray-200 rounded-lg bg-gray-50/50">
                <summary className="px-3 py-2 font-medium text-gray-600 cursor-pointer hover:text-gray-900 select-none flex items-center justify-between">
                  <span>Raw Webhook Ingestion Payload</span>
                  <ChevronDown className="w-3.5 h-3.5 text-gray-400" />
                </summary>
                <div className="p-3 border-t border-gray-200 bg-slate-900 text-slate-100 font-mono text-[11px] rounded-b-lg overflow-x-auto">
                  <pre>{typeof enquiry.raw_payload === 'string' ? enquiry.raw_payload : JSON.stringify(enquiry.raw_payload, null, 2)}</pre>
                </div>
              </details>
            )}
          </section>

          {/* Follow-up Scheduler */}
          <section className="space-y-2 rounded-xl border border-gray-100 bg-amber-50/30 p-3.5">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-amber-700 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-600" />
              Follow-Up Scheduler
            </h3>

            <div className="space-y-2">
              <input
                type="datetime-local"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-amber-500"
              />

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSaveFollowUp(addDays(new Date(), 1).toISOString())}
                  className="rounded bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveFollowUp(addDays(new Date(), 3).toISOString())}
                  className="rounded bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  In 3 Days
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveFollowUp(addDays(new Date(), 7).toISOString())}
                  className="rounded bg-white border border-amber-200 px-2.5 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-100 transition-colors"
                >
                  Next Week
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveFollowUp(followUpDate ? new Date(followUpDate).toISOString() : '')}
                  disabled={savingFollowUp}
                  className="ml-auto rounded bg-amber-600 px-3 py-1 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-50 transition-colors flex items-center gap-1"
                >
                  <Clock className="w-3 h-3" />
                  {savingFollowUp ? 'Saving…' : 'Set Deadline'}
                </button>
              </div>
            </div>
          </section>

          {/* Quick Notes */}
          <section className="space-y-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-gray-500" />
              Notes & Remarks
            </h3>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Interested in chemical peel for pigmentation; budget around ₹5,000. Prefers Saturday morning stays."
              rows={3}
              className="w-full rounded-lg border border-gray-200 p-2.5 text-xs text-gray-800 focus:outline-none focus:ring-2 focus:ring-sky-500 resize-none"
            />
            <div className="flex justify-end">
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={savingNotes}
                className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:opacity-50 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                {savingNotes ? 'Saving…' : 'Save Notes'}
              </button>
            </div>
          </section>

          {/* Activity Timeline */}
          <section className="space-y-3 pt-2">
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">
              Activity Timeline
            </h3>
            <TimelineSection key={timelineKey} enquiryId={enquiry.id} />
          </section>

          {/* Stay details if available */}
          {stay && (
            <section className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-1 text-xs">
              <h3 className="text-[11px] font-semibold uppercase tracking-wide text-blue-700 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-blue-600" />
                Linked Stay
              </h3>
              <p className="text-gray-800">
                <span className="font-medium">Stay: </span>
                {format(new Date(stay.check_in_date), 'd MMM yyyy')} → {format(new Date(stay.check_out_date), 'd MMM yyyy')}
              </p>
              <p className="text-gray-800 capitalize">
                <span className="font-medium">Status: </span>
                {stay.status.replace('_', ' ')}
              </p>
            </section>
          )}

        </div>
      </div>

      {/* Mark Lost Modal */}
      <MarkLostModal
        enquiry={enquiry}
        open={showLostModal}
        onOpenChange={setShowLostModal}
        onSuccess={(reason) => {
          setStatus('lost')
          setLostReason(reason)
          setTimelineKey((k) => k + 1)
          router.refresh()
        }}
      />
    </>
  )
}
