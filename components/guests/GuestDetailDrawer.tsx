'use client'

import { useEffect, useState } from 'react'
import { X, Phone, MessageCircle, Mail, Calendar, Save, Edit2, User } from 'lucide-react'
import { format } from 'date-fns'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { getWhatsAppUrl, formatIndianPhone, parseDbDate, GUEST_TYPE_LABELS, PREFERRED_CHANNEL_LABELS } from '@/lib/utils'
import { AddStayButton } from '@/components/stays/AddStayButton'
import { GuestReviewButton } from '@/components/reviews/GuestReviewButton'
import { GuestTagsEditor } from './GuestTagsEditor'
import type { Guest, GuestType, PreferredChannel } from '@/types'

type TimelineItem = {
  id: string
  kind: 'enquiry' | 'stay' | 'note' | 'campaign' | 'review'
  at: string
  title: string
  detail?: string
}

const KIND_STYLE: Record<string, string> = {
  enquiry: 'bg-sky-100 text-sky-700',
  stay: 'bg-emerald-100 text-emerald-700',
  campaign: 'bg-violet-100 text-violet-700',
  review: 'bg-amber-100 text-amber-700',
  note: 'bg-gray-100 text-gray-700',
}

interface GuestDetailDrawerProps {
  guest: Guest
  onClose: () => void
  onUpdated?: () => void
}

export function GuestDetailDrawer({ guest, onClose, onUpdated }: GuestDetailDrawerProps) {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<'details' | 'timeline' | 'notes'>('details')

  const [editing, setEditing] = useState(false)
  const [formData, setFormData] = useState({
    name: guest.name || '',
    phone: guest.phone || '',
    email: guest.email || '',
    guest_type: (guest.guest_type ?? '') as GuestType | '',
    preferred_channel: (guest.preferred_channel ?? 'whatsapp') as PreferredChannel,
    birthday: guest.birthday || '',
    anniversary: guest.anniversary || '',
    city: guest.city || '',
    address: guest.address || '',
  })

  const [preferences, setPreferences] = useState(guest.preferences || '')
  const [notes, setNotes] = useState(guest.notes || '')
  const [savingNotes, setSavingNotes] = useState(false)
  const [savingProfile, setSavingProfile] = useState(false)

  const [whatsappOptIn, setWhatsappOptIn] = useState(!!guest.whatsapp_opt_in)
  const [emailOptIn, setEmailOptIn] = useState(!!guest.email_opt_in)
  const [savingConsent, setSavingConsent] = useState(false)

  const [timeline, setTimeline] = useState<TimelineItem[]>([])
  const [loadingTimeline, setLoadingTimeline] = useState(false)

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  useEffect(() => {
    let cancelled = false
    async function load() {
      setLoadingTimeline(true)
      try {
        const res = await fetch(`/api/guests/${guest.id}/timeline`)
        const j = await res.json().catch(() => ({}))
        if (!cancelled) setTimeline(Array.isArray(j.items) ? j.items : [])
      } catch {
        if (!cancelled) setTimeline([])
      } finally {
        if (!cancelled) setLoadingTimeline(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [guest.id])

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault()
    setSavingProfile(true)
    try {
      const res = await fetch(`/api/guests/${guest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: formData.name.trim(),
          phone: formData.phone,
          email: formData.email || null,
          guest_type: formData.guest_type || null,
          preferred_channel: formData.preferred_channel,
          birthday: formData.birthday || null,
          anniversary: formData.anniversary || null,
          city: formData.city || null,
          address: formData.address || null,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Failed to update guest profile')
        return
      }
      toast.success('Guest profile updated')
      setEditing(false)
      if (onUpdated) onUpdated()
      router.refresh()
    } finally {
      setSavingProfile(false)
    }
  }

  async function saveNotes() {
    setSavingNotes(true)
    try {
      const res = await fetch(`/api/guests/${guest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ preferences, notes }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Failed to save notes')
        return
      }
      toast.success('Notes saved')
      if (onUpdated) onUpdated()
      router.refresh()
    } finally {
      setSavingNotes(false)
    }
  }

  async function saveConsent(nextWa: boolean, nextEmail: boolean) {
    setSavingConsent(true)
    try {
      const res = await fetch(`/api/guests/${guest.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          whatsapp_opt_in: nextWa,
          email_opt_in: nextEmail,
          ...(nextWa || nextEmail ? { unsubscribed_at: null } : {}),
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not update consent')
        return
      }
      setWhatsappOptIn(nextWa)
      setEmailOptIn(nextEmail)
      toast.success('Consent updated')
      router.refresh()
    } finally {
      setSavingConsent(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-40 bg-black/30 backdrop-blur-[1px]" onClick={onClose} aria-hidden />

      <div
        className="fixed right-0 top-0 z-50 flex h-full w-full max-w-lg flex-col bg-white shadow-2xl"
        role="dialog"
        aria-modal
        aria-label={`Guest profile — ${guest.name}`}
      >
        {/* Profile Header */}
        <div className="border-b border-gray-100 bg-gray-50/60 p-5">
          <div className="flex items-start justify-between">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-gray-900 truncate">{guest.name}</h2>
                <span className="font-mono text-[11px] font-semibold text-gray-400 bg-gray-200/70 px-1.5 py-0.5 rounded">
                  #GST-{guest.id.slice(0, 6).toUpperCase()}
                </span>
              </div>

              <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-gray-600">
                <a href={`tel:${guest.phone}`} className="font-mono font-medium text-gray-800 hover:text-brand flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5 text-brand" />
                  {formatIndianPhone(guest.phone || '')}
                </a>

                {guest.email && (
                  <span className="flex items-center gap-1 text-gray-500">
                    <Mail className="w-3.5 h-3.5 text-gray-400" />
                    {guest.email}
                  </span>
                )}

                <span className="inline-flex items-center gap-1 rounded bg-brand-tint px-2 py-0.5 text-[11px] font-semibold text-brand-deep">
                  {guest.source}
                </span>
                {guest.guest_type && (
                  <span className="inline-flex items-center gap-1 rounded bg-violet-50 px-2 py-0.5 text-[11px] font-semibold text-violet-700">
                    {GUEST_TYPE_LABELS[guest.guest_type] ?? guest.guest_type}
                  </span>
                )}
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

          <div className="mt-4 flex flex-wrap items-center gap-2 pt-2 border-t border-gray-200/60">
            <AddStayButton guestId={guest.id}>
              <span className="inline-flex items-center gap-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-brand-deep transition-colors">
                <Calendar className="w-3.5 h-3.5" />
                Book Stay
              </span>
            </AddStayButton>

            <a
              href={getWhatsAppUrl(guest.phone || '', `Hi ${guest.name}, how can we help with your stay plans?`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 hover:text-green-600 transition-colors"
            >
              <MessageCircle className="w-3.5 h-3.5 text-green-500" />
              WhatsApp
            </a>

            <GuestReviewButton guest={{ id: guest.id, name: guest.name, phone: guest.phone }} />

            <button
              onClick={() => setEditing((e) => !e)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5 text-gray-500" />
              {editing ? 'Cancel Edit' : 'Edit Profile'}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-gray-100 bg-white px-5 text-xs font-semibold text-gray-500">
          {(
            [
              ['details', 'Profile'],
              ['timeline', 'Timeline'],
              ['notes', 'Preferences & Notes'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`py-3 px-3 border-b-2 transition-colors ${
                activeTab === key ? 'border-brand text-brand-deep' : 'border-transparent hover:text-gray-900'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {/* TAB: DETAILS */}
          {activeTab === 'details' && (
            <div className="space-y-5">
              {editing ? (
                <form onSubmit={saveProfile} className="space-y-3 rounded-xl border border-brand/20 bg-brand-tint/20 p-4 text-xs">
                  <h3 className="font-bold text-gray-900">Edit Guest Info</h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Full Name</label>
                      <input
                        type="text"
                        value={formData.name}
                        onChange={(e) => setFormData((f) => ({ ...f, name: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Phone</label>
                      <input
                        type="text"
                        value={formData.phone}
                        onChange={(e) => setFormData((f) => ({ ...f, phone: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Email</label>
                      <input
                        type="email"
                        value={formData.email}
                        onChange={(e) => setFormData((f) => ({ ...f, email: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Guest type</label>
                      <select
                        value={formData.guest_type}
                        onChange={(e) => setFormData((f) => ({ ...f, guest_type: e.target.value as GuestType | '' }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      >
                        <option value="">Not set</option>
                        {Object.entries(GUEST_TYPE_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Preferred channel</label>
                      <select
                        value={formData.preferred_channel}
                        onChange={(e) => setFormData((f) => ({ ...f, preferred_channel: e.target.value as PreferredChannel }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      >
                        {Object.entries(PREFERRED_CHANNEL_LABELS).map(([val, label]) => (
                          <option key={val} value={val}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">City</label>
                      <input
                        type="text"
                        value={formData.city}
                        onChange={(e) => setFormData((f) => ({ ...f, city: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Birthday</label>
                      <input
                        type="date"
                        value={formData.birthday}
                        onChange={(e) => setFormData((f) => ({ ...f, birthday: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-gray-500 mb-1 font-medium">Anniversary</label>
                      <input
                        type="date"
                        value={formData.anniversary}
                        onChange={(e) => setFormData((f) => ({ ...f, anniversary: e.target.value }))}
                        className="w-full rounded-lg border border-gray-200 p-2 bg-white"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-gray-500 mb-1 font-medium">Address</label>
                    <textarea
                      value={formData.address}
                      onChange={(e) => setFormData((f) => ({ ...f, address: e.target.value }))}
                      rows={2}
                      className="w-full rounded-lg border border-gray-200 p-2 bg-white resize-none"
                    />
                  </div>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setEditing(false)}
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-gray-600 bg-white hover:bg-gray-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={savingProfile}
                      className="rounded-lg bg-brand px-3 py-1.5 font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
                    >
                      {savingProfile ? 'Saving…' : 'Save Changes'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-xl border border-gray-100 bg-gray-50/50 p-4 text-xs space-y-3">
                  <h3 className="font-semibold uppercase tracking-wide text-gray-400 text-[11px] flex items-center gap-1.5">
                    <User className="w-3.5 h-3.5 text-brand" />
                    Guest details
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-gray-400 font-medium">Guest type: </span>
                      <span className="font-semibold text-gray-800">
                        {guest.guest_type ? GUEST_TYPE_LABELS[guest.guest_type] ?? guest.guest_type : 'Not set'}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-medium">Preferred channel: </span>
                      <span className="font-semibold text-gray-800">
                        {guest.preferred_channel ? PREFERRED_CHANNEL_LABELS[guest.preferred_channel] : 'WhatsApp'}
                      </span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-medium">City: </span>
                      <span className="font-semibold text-gray-800">{guest.city || '—'}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-medium">Added: </span>
                      <span className="font-semibold text-gray-800">{format(parseDbDate(guest.created_at), 'd MMM yyyy')}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-medium">Birthday: </span>
                      <span className="font-semibold text-gray-800">{guest.birthday || '—'}</span>
                    </div>
                    <div>
                      <span className="text-gray-400 font-medium">Anniversary: </span>
                      <span className="font-semibold text-gray-800">{guest.anniversary || '—'}</span>
                    </div>
                  </div>
                  {guest.address && (
                    <div>
                      <span className="text-gray-400 font-medium">Address: </span>
                      <span className="text-gray-800">{guest.address}</span>
                    </div>
                  )}
                </div>
              )}

              {/* Consent */}
              <section className="rounded-xl border border-gray-100 bg-white p-4 text-xs space-y-3">
                <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Consent &amp; marketing</h3>
                {guest.unsubscribed_at && (
                  <p className="rounded-lg bg-red-50 border border-red-100 px-3 py-2 text-red-700">
                    Unsubscribed on {format(parseDbDate(guest.unsubscribed_at), 'd MMM yyyy')}. Campaigns will not be sent.
                  </p>
                )}
                <label className="flex items-center gap-2 font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={whatsappOptIn}
                    disabled={savingConsent}
                    onChange={(e) => void saveConsent(e.target.checked, emailOptIn)}
                  />
                  WhatsApp opt-in {guest.whatsapp_opt_in_at ? `(${format(parseDbDate(guest.whatsapp_opt_in_at), 'd MMM yyyy')})` : ''}
                </label>
                <label className="flex items-center gap-2 font-medium text-gray-700">
                  <input
                    type="checkbox"
                    checked={emailOptIn}
                    disabled={savingConsent}
                    onChange={(e) => void saveConsent(whatsappOptIn, e.target.checked)}
                  />
                  Email opt-in {guest.email_opt_in_at ? `(${format(parseDbDate(guest.email_opt_in_at), 'd MMM yyyy')})` : ''}
                </label>
              </section>

              <GuestTagsEditor
                guestId={guest.id}
                initialTags={guest.tags}
                onChanged={() => {
                  if (onUpdated) onUpdated()
                  router.refresh()
                }}
              />
            </div>
          )}

          {/* TAB: TIMELINE */}
          {activeTab === 'timeline' && (
            <div className="space-y-3 text-xs">
              <h3 className="font-semibold uppercase tracking-wide text-gray-400 text-[11px]">
                Unified timeline — enquiries, stays, campaigns, reviews, notes
              </h3>
              {loadingTimeline ? (
                <p className="text-gray-400">Loading timeline…</p>
              ) : timeline.length === 0 ? (
                <div className="rounded-xl border border-dashed border-gray-200 p-8 text-center text-gray-400">
                  No activity yet.
                </div>
              ) : (
                <ul className="space-y-2">
                  {timeline.map((item) => (
                    <li key={item.id} className="rounded-xl border border-gray-100 bg-white p-3.5 shadow-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${KIND_STYLE[item.kind] ?? 'bg-gray-100 text-gray-700'}`}>
                          {item.kind}
                        </span>
                        <span className="text-[11px] text-gray-400">
                          {item.at ? format(parseDbDate(item.at), 'd MMM yyyy, h:mm a') : ''}
                        </span>
                      </div>
                      <div className="font-semibold text-gray-800">{item.title}</div>
                      {item.detail && <div className="text-gray-500">{item.detail}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {/* TAB: NOTES */}
          {activeTab === 'notes' && (
            <div className="space-y-4 text-xs">
              <div className="space-y-2">
                <h3 className="font-semibold uppercase tracking-wide text-gray-400 text-[11px]">Preferences</h3>
                <textarea
                  value={preferences}
                  onChange={(e) => setPreferences(e.target.value)}
                  placeholder="e.g. Vegetarian meals, high floor, late check-out…"
                  rows={4}
                  className="w-full rounded-xl border border-gray-200 p-3 text-xs text-gray-800 focus:ring-2 focus:ring-brand resize-none"
                />
              </div>
              <div className="space-y-2">
                <h3 className="font-semibold uppercase tracking-wide text-gray-400 text-[11px]">Internal notes</h3>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Internal notes about this guest…"
                  rows={3}
                  className="w-full rounded-xl border border-gray-200 p-3 text-xs text-gray-800 focus:ring-2 focus:ring-brand resize-none"
                />
              </div>
              <div className="flex justify-end pt-2">
                <button
                  type="button"
                  onClick={() => void saveNotes()}
                  disabled={savingNotes}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingNotes ? 'Saving…' : 'Save Notes'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  )
}
