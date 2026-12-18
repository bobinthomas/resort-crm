'use client'

import { useState } from 'react'
import { X, Calendar, BedDouble, AlertCircle } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { addDaysToDateStr } from '@/lib/date-range'
import { STAY_STATUS_LABELS } from '@/lib/utils'
import { useRoomsPackages } from '@/hooks/useRoomsPackages'
import type { Stay, StayStatus } from '@/types'

interface EditStayModalProps {
  stay: Stay
  onClose: () => void
  onUpdated?: () => void
}

export function EditStayModal({ stay, onClose, onUpdated }: EditStayModalProps) {
  const router = useRouter()
  const [loading, setLoading] = useState(false)
  const packages = useRoomsPackages(true)

  const [checkInDate, setCheckInDate] = useState(stay.check_in_date)
  const [checkOutDate, setCheckOutDate] = useState(stay.check_out_date)
  const [status, setStatus] = useState<StayStatus>(stay.status)
  const [roomPackage, setRoomPackage] = useState(stay.room_package || '')
  const [partySize, setPartySize] = useState(stay.party_size ? String(stay.party_size) : '')
  const [hostName, setHostName] = useState(stay.host_name || '')
  const [notes, setNotes] = useState(stay.notes || '')
  const [cancellationReason, setCancellationReason] = useState(stay.cancellation_reason || '')

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!checkInDate || !checkOutDate || checkOutDate <= checkInDate) {
      toast.error('Check-out must be after check-in')
      return
    }
    setLoading(true)

    const supabase = createClient()
    const party = Number.parseInt(partySize, 10)
    const wasCancelled = stay.status === 'cancelled'
    const { error } = await supabase
      .from('stays')
      .update({
        check_in_date: checkInDate,
        check_out_date: checkOutDate,
        status,
        room_package: roomPackage || null,
        party_size: Number.isFinite(party) && party > 0 ? party : null,
        host_name: hostName || null,
        notes: notes || null,
        cancellation_reason: status === 'cancelled' ? cancellationReason || null : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', stay.id)

    if (error) {
      toast.error('Failed to update stay: ' + error.message)
    } else {
      if (status === 'cancelled' && !wasCancelled) {
        try {
          await fetch(`/api/stays/${stay.id}/alerts/cancelled`, { method: 'POST' })
        } catch {
          /* non-blocking */
        }
      }
      toast.success('Stay updated')
      if (onUpdated) onUpdated()
      onClose()
      router.refresh()
    }
    setLoading(false)
  }

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-[1px] flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl p-6 w-full max-w-lg shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
          <div>
            <h2 className="text-base font-bold text-gray-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-brand" />
              Edit Stay
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              Guest: <span className="font-semibold text-gray-800">{stay.guest?.name || 'Unknown'}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="text-gray-400 hover:text-gray-600 rounded-lg p-1 hover:bg-gray-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div>
            <label className="block font-medium text-gray-700 mb-1">Stay Status *</label>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as StayStatus)}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs font-semibold text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {Object.entries(STAY_STATUS_LABELS).map(([val, label]) => (
                <option key={val} value={val}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          {status === 'cancelled' && (
            <div className="bg-red-50 p-3 rounded-xl border border-red-100 space-y-1">
              <label className="block font-bold text-red-800 flex items-center gap-1">
                <AlertCircle className="w-3.5 h-3.5 text-red-600" />
                Cancellation Reason
              </label>
              <input
                type="text"
                placeholder="e.g. Guest requested cancellation, travel change…"
                value={cancellationReason}
                onChange={(e) => setCancellationReason(e.target.value)}
                className="w-full border border-red-200 rounded-lg p-2 text-xs text-gray-900 bg-white"
              />
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-gray-700 mb-1">Check-in date *</label>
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
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
            <div>
              <label className="block font-medium text-gray-700 mb-1">Check-out date *</label>
              <input
                type="date"
                value={checkOutDate}
                min={checkInDate ? addDaysToDateStr(checkInDate, 1) : undefined}
                onChange={(e) => setCheckOutDate(e.target.value)}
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
                value={roomPackage}
                onChange={(e) => setRoomPackage(e.target.value)}
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
              >
                <option value="">Not set</option>
                {roomPackage && !packages.includes(roomPackage) ? <option value={roomPackage}>{roomPackage}</option> : null}
                {packages.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-medium text-gray-700 mb-1">Party size</label>
              <input
                type="number"
                min={1}
                max={50}
                value={partySize}
                onChange={(e) => setPartySize(e.target.value)}
                placeholder="2"
                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-gray-700 mb-1">Host / assigned staff</label>
            <input
              type="text"
              value={hostName}
              onChange={(e) => setHostName(e.target.value)}
              placeholder="Staff name"
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>

          <div>
            <label className="block font-medium text-gray-700 mb-1">Notes</label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
              className="w-full border border-gray-200 rounded-xl px-3 py-2 text-xs text-gray-900 focus:outline-none focus:ring-2 focus:ring-brand resize-none"
            />
          </div>

          <div className="flex gap-2 pt-2 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 border border-gray-200 rounded-xl py-2 font-semibold text-gray-600 hover:bg-gray-50 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 bg-brand text-white rounded-xl py-2 font-semibold hover:bg-brand-deep disabled:opacity-50 transition-colors shadow-xs"
            >
              {loading ? 'Saving…' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
