'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import type { TenantSettings } from '@/lib/settings'

function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint: string }) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 py-2">
      <span>
        <span className="block text-sm font-medium text-ink">{label}</span>
        <span className="block text-xs text-ink-2">{hint}</span>
      </span>
      <span
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? 'bg-brand' : 'bg-line-2'
        }`}
      >
        <span
          className={`inline-block h-4.5 w-4.5 transform rounded-full bg-white shadow transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
        />
      </span>
    </label>
  )
}

export function NotificationsSettingsPanel({ initialSettings }: { initialSettings: TenantSettings }) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          digest_email: settings.digest_email,
          digest_enabled: settings.digest_enabled,
          reminders_enabled: settings.reminders_enabled,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not save settings')
        return
      }
      setSettings(j)
      toast.success('Saved')
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Automated sends</h2>
        <div className="mt-2 divide-y divide-line">
          <Toggle
            checked={settings.reminders_enabled}
            onChange={(v) => setSettings((s) => ({ ...s, reminders_enabled: v }))}
            label="Stay reminders"
            hint="Send the WhatsApp reminder template to guests on the day of their stay."
          />
          <Toggle
            checked={settings.digest_enabled}
            onChange={(v) => setSettings((s) => ({ ...s, digest_enabled: v }))}
            label="Daily follow-up digest email"
            hint="Email a summary of overdue follow-ups each morning."
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Digest email recipient</h2>
        <div className="mt-3">
          <label htmlFor="digest-email" className="block text-xs font-medium text-ink-2">
            Send the daily digest to
          </label>
          <input
            id="digest-email"
            type="email"
            value={settings.digest_email || ''}
            onChange={(e) => setSettings((s) => ({ ...s, digest_email: e.target.value }))}
            placeholder="owner@resort.com"
            className="mt-1 w-full max-w-sm rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
          />
        </div>
      </section>

      <button
        type="submit"
        disabled={saving}
        className="rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
      >
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
