'use client'

import { useState, type ButtonHTMLAttributes } from 'react'
import { Plus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import { ENQUIRY_SOURCES } from '@/lib/utils'
import { normalizePhoneForStorage } from '@/lib/guest-match'
import type { EnquirySource } from '@/types'

const initialForm = {
  name: '',
  phone: '',
  email: '',
  source: 'Walk-in' as EnquirySource,
  notes: '',
  whatsapp_opt_in: true,
  email_opt_in: false,
}

export function AddGuestButton({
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
  const router = useRouter()

  function set<K extends keyof typeof initialForm>(key: K, value: (typeof initialForm)[K]) {
    setForm((f) => ({ ...f, [key]: value }))
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const supabase = createClient()
    const { data: profile } = await supabase
      .from('profiles')
      .select('tenant_id')
      .single()

    const nowIso = new Date().toISOString()
    const { error } = await supabase.from('guests').insert({
      name: form.name.trim(),
      phone: normalizePhoneForStorage(form.phone),
      email: form.email || null,
      source: form.source,
      notes: form.notes || null,
      tenant_id: profile?.tenant_id,
      whatsapp_opt_in: form.whatsapp_opt_in,
      whatsapp_opt_in_at: form.whatsapp_opt_in ? nowIso : null,
      whatsapp_opt_in_source: form.whatsapp_opt_in ? 'staff_entry' : null,
      email_opt_in: form.email_opt_in,
      email_opt_in_at: form.email_opt_in ? nowIso : null,
      email_opt_in_source: form.email_opt_in ? 'staff_entry' : null,
    })

    if (error) {
      toast.error('Failed to add guest')
    } else {
      toast.success(`Guest added: ${form.name}`)
      setOpen(false)
      setForm(initialForm)
      router.refresh()
    }
    setLoading(false)
  }

  return (
    <>
      {!hideTrigger && (
        <button
          {...rest}
          type="button"
          onClick={() => setOpen(true)}
          className={className ?? 'flex items-center gap-2 bg-brand text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-deep transition-colors'}
        >
          <Plus className="w-4 h-4" />
          Add Guest
        </button>
      )}

      {open && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl p-6 w-full max-w-md shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-gray-900">Add New Guest</h2>
              <button
                onClick={() => setOpen(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Guest Name *
                </label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => set('name', e.target.value)}
                  required
                  placeholder="Anita Menon"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Phone *
                </label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => set('phone', e.target.value)}
                  required
                  placeholder="9876543210"
                  maxLength={10}
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => set('email', e.target.value)}
                  placeholder="anita@example.com"
                  className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Source *
                </label>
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
                <label className="block text-sm font-medium text-gray-700 mb-1">Notes</label>
                <textarea
                  value={form.notes}
                  onChange={(e) => set('notes', e.target.value)}
                  rows={2}
                  placeholder="Skin type, allergies, preferences…"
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
                  {loading ? 'Adding…' : 'Add Guest'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}
