'use client'

import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { GUEST_TYPE_LABELS } from '@/lib/utils'
import type { RoomPackage, RoomPackageType } from '@/types'

const TYPE_OPTIONS: { value: RoomPackageType; label: string }[] = [
  { value: 'stay', label: 'Stay' },
  { value: 'dining', label: 'Dining' },
  { value: 'wellness', label: 'Wellness' },
  { value: 'event', label: 'Event' },
]

/** Rooms & packages list — used by the website widget and enquiry/booking pickers. */
export function RoomsPackagesPanel() {
  const [items, setItems] = useState<RoomPackage[]>([])
  const [loading, setLoading] = useState(true)
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<RoomPackageType>('stay')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/settings/rooms-packages')
      const j = await res.json().catch(() => ({}))
      if (res.ok) setItems(j.items ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function addItem() {
    const name = newName.trim()
    if (!name) return
    setBusy(true)
    try {
      const res = await fetch('/api/settings/rooms-packages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type: newType }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not add')
        return
      }
      setItems((list) => [...list, j.item])
      setNewName('')
      toast.success('Added')
    } finally {
      setBusy(false)
    }
  }

  async function patchItem(id: string, patch: Partial<RoomPackage>) {
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)))
    const res = await fetch('/api/settings/rooms-packages', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, ...patch }),
    })
    if (!res.ok) {
      toast.error('Could not update')
      void load()
    }
  }

  async function removeItem(id: string) {
    if (!confirm('Remove this room or package from the list?')) return
    const res = await fetch(`/api/settings/rooms-packages?id=${encodeURIComponent(id)}`, { method: 'DELETE' })
    if (!res.ok) {
      toast.error('Could not remove')
      return
    }
    setItems((list) => list.filter((i) => i.id !== id))
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Rooms &amp; packages</h2>
        <p className="mt-1 text-xs text-ink-2">
          Shown in the website widget&apos;s interest dropdown and used as the options for enquiries and stays. Inactive items stay
          on old records but are hidden from new pickers.
        </p>

        {loading ? (
          <div className="mt-4 h-24 animate-pulse rounded-lg bg-line-2" />
        ) : items.length === 0 ? (
          <p className="mt-4 text-sm text-ink-3">No rooms or packages yet.</p>
        ) : (
          <div className="mt-4 space-y-1.5">
            {items.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-white px-3 py-2">
                <input
                  defaultValue={item.name}
                  onBlur={(e) => {
                    const name = e.target.value.trim()
                    if (name && name !== item.name) void patchItem(item.id, { name })
                  }}
                  className="min-w-0 flex-1 rounded-control border border-transparent px-1.5 py-1 text-sm text-ink hover:border-line focus:border-brand focus:outline-none"
                />
                <select
                  value={item.type}
                  onChange={(e) => void patchItem(item.id, { type: e.target.value as RoomPackageType })}
                  className="rounded-control border border-line bg-white px-2 py-1 text-xs text-ink-2 focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  {TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs text-ink-2">
                  <input
                    type="checkbox"
                    checked={!!item.active}
                    onChange={(e) => void patchItem(item.id, { active: e.target.checked })}
                  />
                  Active
                </label>
                <button
                  type="button"
                  onClick={() => void removeItem(item.id)}
                  className="rounded-md p-1 text-red-600 hover:bg-red-50"
                  title="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="mt-4 flex flex-wrap gap-2">
          <input
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault()
                void addItem()
              }
            }}
            placeholder="e.g. Garden View Cottage"
            className="min-w-[180px] flex-1 rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
          />
          <select
            value={newType}
            onChange={(e) => setNewType(e.target.value as RoomPackageType)}
            className="rounded-control border border-line bg-white px-3 py-2 text-sm text-ink focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {TYPE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy}
            onClick={() => void addItem()}
            className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-line-2 disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Add
          </button>
        </div>
      </section>
    </div>
  )
}

/** Unused re-export guard to keep guest type labels available for future filters. */
export const PACKAGE_TYPE_LABELS = GUEST_TYPE_LABELS
