'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Check, Copy } from 'lucide-react'
import type { TenantSettings } from '@/lib/settings'

export function WidgetSettingsPanel({ initialSettings }: { initialSettings: TenantSettings }) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [copied, setCopied] = useState(false)

  const configUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/public/widget-config` : '/api/public/widget-config'

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          website_wa_number: settings.website_wa_number,
          website_tel_number: settings.website_tel_number,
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

  async function copyConfigUrl() {
    await navigator.clipboard.writeText(configUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 1500)
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Website floating widget</h2>
        <p className="mt-1 text-xs text-ink-2">
          The WhatsApp/call button on your website. These values are the source of truth — update them here, then keep the
          WordPress snippet's <code className="rounded bg-line-2 px-1">SE_WA_NUMBER</code> /{' '}
          <code className="rounded bg-line-2 px-1">SE_TEL_NUMBER</code> in sync until it's wired to fetch automatically.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="wa-number" className="block text-xs font-medium text-ink-2">
              WhatsApp number
            </label>
            <input
              id="wa-number"
              value={settings.website_wa_number || ''}
              onChange={(e) => setSettings((s) => ({ ...s, website_wa_number: e.target.value.replace(/[^0-9]/g, '') }))}
              placeholder="919947785273"
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
            <p className="mt-1 text-xs text-ink-3">Digits only, country code first, no +.</p>
          </div>
          <div>
            <label htmlFor="tel-number" className="block text-xs font-medium text-ink-2">
              Call number
            </label>
            <input
              id="tel-number"
              value={settings.website_tel_number || ''}
              onChange={(e) => setSettings((s) => ({ ...s, website_tel_number: e.target.value }))}
              placeholder="+919947785273"
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
        </div>
        <p className="mt-3 text-xs text-ink-3">
          Brand color and rooms & packages dropdown are managed on the{' '}
          <a href="/settings/general" className="text-brand hover:underline">
            General
          </a>{' '}
          and{' '}
          <a href="/settings/rooms-packages" className="text-brand hover:underline">
            Rooms & Packages
          </a>{' '}
          tabs — the widget picks both up from the same public config below.
        </p>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Public config endpoint</h2>
        <p className="mt-1 text-xs text-ink-2">
          A read-only JSON feed of the values above, for the website to eventually fetch instead of hardcoding them in PHP.
        </p>
        <div className="mt-3 flex items-center gap-2">
          <code className="flex-1 truncate rounded-control border border-line bg-line-2/40 px-3 py-2 text-xs text-ink-2">
            {configUrl}
          </code>
          <button
            type="button"
            onClick={() => void copyConfigUrl()}
            className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-2 text-sm font-medium text-ink hover:bg-line-2"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-green-600" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy'}
          </button>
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
