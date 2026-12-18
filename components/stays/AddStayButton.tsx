'use client'

import { useEffect, useState } from 'react'
import { Calendar, X, User, BedDouble, FileText } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { addDaysToDateStr, tenantDateOf } from '@/lib/date-range'
import { useRoomsPackages } from '@/hooks/useRoomsPackages'

type GuestOption = { id: string; name: string; phone: string }
type HostOption = { id: string; full_name: string }

interface AddStayButtonProps {
  guestId?: string
  className?: string
  children?: React.ReactNode
  onSuccess?: () => void
}

export function AddStayButton({ guestId, className, children, onSuccess }: AddStayButtonProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [guests, setGuests] = useState<GuestOption[]>([])
  const [hosts, setHosts] = useState<HostOption[]>([])
  const packages = useRoomsPackages(open)
  const today = tenantDateOf()
  const [form, setForm] = useState({
    guest_id: guestId || '',
    check_in_date: today,
    check_out_date: addDaysToDateStr(today, 1),
    party_size: '',
    room_package: '',
    host_name: '',
    notes: '',
  })
  const router = useRouter()

  useEffect(() => {
    if (!open) return
    const supabase = createClient()
    void supabase
      .from('guests')
      .select('id, name, phone')
      .order('name', { ascending: true })
      .then(({ data }) => setGuests((data ?? []) as GuestOption[]))
    void supabase
      .from('profiles')
      .select('id, full_name')
      .order('full_name', { ascending: true })
      .then(({ data }) => setHosts((data ?? []) as HostOption[]))
  }, [open])

  async function handleOpen() {
    const t = tenantDateOf()
    setForm((f) => ({
      ...f,
      guest_id: guestId || f.guest_id,
      check_in_date: f.check_in_date || t,
      check_out_date: f.check_out_date || addDaysToDateStr(t, 1),
    }))
    setOpen(true)
  }

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.guest_id) {
      toast.error('Select a guest')
      return
    }
    if (!form.check_in_date || !form.check_out_date || form.check_out_date <= form.check_in_date) {
      toast.error('Check-out must be after check-in')
      return
    }
    setLoading(true)

    const supabase = createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { data: profile } = user
      ? await supabase.from('profiles').select('tenant_id').eq('id', user.id).single()
      : { data: null }

    const party = Number.parseInt(form.party_size, 10)
    const { data: created, error } = await supabase
      .from('stays')
      .insert({
        guest_id: form.guest_id,
        check_in_date: form.check_in_date,
        check_out_date: form.check_out_date,
        party_size: Number.isFinite(party) && party > 0 ? party : null,
        room_package: form.room_package || null,
        host_name: form.host_name || null,
        notes: form.notes || null,
        tenant_id: profile?.tenant_id,
        status: 'confirmed',
      })
      .select('id')
      .single()

    if (error) {
      toast.error('Failed to book stay: ' + error.message)
    } else {
      if (created?.id) {
        try {
          const res = await fetch(`/api/stays/${created.id}/send-confirmation`, { method: 'POST' })
          if (!res.ok) {
            const j = (await res.json().catch(() => ({}))) as { error?: string }
            console.warn('Booking WhatsApp confirmation:', j.error ?? res.status)
          }
        } catch (err) {
          console.warn('Booking WhatsApp confirmation failed', err)
        }
      }
      toast.success('Stay booked successfully!')
      setOpen(false)
      if (onSuccess) onSuccess()
      router.refresh()
    }
    setLoading(false)
  }

  return (
    <>
      <button
        onClick={handleOpen}
        className={className ?? 'flex items-center gap-2 bg-brand text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-deep transition-colors shadow-xs'}
      >
        {children ?? (
          <>
            <Calendar className="h-4 w-4 shrink-0" aria-hidden />
            Book Stay
          </>
        )}
      </button>

      {open && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
                  <Calendar className="w-4 h-4 text-brand" />
                  Book a Stay
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">Add a confirmed stay for a guest</p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600 rounded-lg p-1 hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 text-xs">
              <div>
                <label className="block font-medium text-gray-700 mb-1 flex items-center gap-1">
                  <User className="w-3.5 h-3.5 text-gray-400" />
                  Guest *
                </label>
                <select
                  value={form.guest_id}
                  onChange={(e) => set('guest_id', e.target.value)}
                  required
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Select a guest…</option>
                  {guests.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.phone})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Check-in date *</label>
                  <input
                    type="date"
                    value={form.check_in_date}
                    onChange={(e) => {
                      set('check_in_date', e.target.value)
                      if (e.target.value && form.check_out_date <= e.target.value) {
                        set('check_out_date', addDaysToDateStr(e.target.value, 1))
                      }
                    }}
                    required
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1">Check-out date *</label>
                  <input
                    type="date"
                    value={form.check_out_date}
                    min={form.check_in_date ? addDaysToDateStr(form.check_in_date, 1) : undefined}
                    onChange={(e) => set('check_out_date', e.target.value)}
                    required
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-gray-700 mb-1 flex items-center gap-1">
                    <BedDouble className="w-3.5 h-3.5 text-brand" />
                    Room / Package
                  </label>
                  <select
                    value={form.room_package}
                    onChange={(e) => set('room_package', e.target.value)}
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  >
                    <option value="">Not set</option>
                    {packages.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-gray-700 mb-1 flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5 text-purple-500" />
                    Party size
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={form.party_size}
                    onChange={(e) => set('party_size', e.target.value)}
                    placeholder="2"
                    className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Host / assigned staff</label>
                <select
                  value={form.host_name}
                  onChange={(e) => set('host_name', e.target.value)}
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  <option value="">Not assigned</option>
                  {hosts.map((h) => (
                    <option key={h.id} value={h.full_name}>
                      {h.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  rows={2}
                  placeholder="Occasion, room request, arrival time…"
                  className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand resize-none"
                />
              </div>

              <div className="flex gap-2 pt-2 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex-1 border border-gray-200 rounded-xl py-2 font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 bg-brand text-white rounded-xl py-2 font-semibold hover:bg-brand-deep disabled:opacity-50 transition-colors shadow-xs"
                >
                  {loading ? 'Booking…' : 'Confirm Booking'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
