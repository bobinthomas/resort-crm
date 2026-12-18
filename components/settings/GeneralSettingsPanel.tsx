'use client'

import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Upload, X } from 'lucide-react'
import type { TenantSettings } from '@/lib/settings'

export function GeneralSettingsPanel({ initialSettings }: { initialSettings: TenantSettings }) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const [uploading, setUploading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: settings.name,
          tagline: settings.tagline,
          address: settings.address,
          phone: settings.phone,
          brand_color: settings.brand_color,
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

  async function handleLogoSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setUploading(true)
    try {
      const fd = new FormData()
      fd.append('file', file)
      const res = await fetch('/api/settings/logo', { method: 'POST', body: fd })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Upload failed')
        return
      }
      setSettings((s) => ({ ...s, logo_url: j.logo_url }))
      toast.success('Logo updated')
      router.refresh()
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleRemoveLogo() {
    const res = await fetch('/api/settings/logo', { method: 'DELETE' })
    if (!res.ok) {
      toast.error('Could not remove logo')
      return
    }
    setSettings((s) => ({ ...s, logo_url: null }))
    router.refresh()
  }

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Logo</h2>
        <p className="mt-1 text-xs text-ink-2">PNG, JPEG, WebP, or SVG. Up to 2MB.</p>
        <div className="mt-4 flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-lg border border-line bg-line-2/40">
            {settings.logo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.logo_url} alt="Property logo" className="h-full w-full object-contain" />
            ) : (
              <span className="text-xs text-ink-3">No logo</span>
            )}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 text-sm font-medium text-ink hover:bg-line-2 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {uploading ? 'Uploading…' : settings.logo_url ? 'Replace' : 'Upload'}
            </button>
            {settings.logo_url ? (
              <button
                type="button"
                onClick={() => void handleRemoveLogo()}
                className="inline-flex items-center gap-1.5 rounded-control border border-line px-3 py-1.5 text-sm font-medium text-red-600 hover:bg-red-50"
              >
                <X className="h-3.5 w-3.5" />
                Remove
              </button>
            ) : null}
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/svg+xml"
            className="hidden"
            onChange={(e) => void handleLogoSelect(e)}
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Property details</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="property-name" className="block text-xs font-medium text-ink-2">
              Property name
            </label>
            <input
              id="property-name"
              value={settings.name}
              onChange={(e) => setSettings((s) => ({ ...s, name: e.target.value }))}
              required
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="property-tagline" className="block text-xs font-medium text-ink-2">
              Tagline (optional)
            </label>
            <input
              id="property-tagline"
              value={settings.tagline || ''}
              onChange={(e) => setSettings((s) => ({ ...s, tagline: e.target.value }))}
              placeholder="Boutique resort & retreats"
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div>
            <label htmlFor="property-phone" className="block text-xs font-medium text-ink-2">
              Phone
            </label>
            <input
              id="property-phone"
              value={settings.phone || ''}
              onChange={(e) => setSettings((s) => ({ ...s, phone: e.target.value }))}
              placeholder="+91 99XXXXXXXX"
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
          <div>
            <label htmlFor="property-color" className="block text-xs font-medium text-ink-2">
              Brand color
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="property-color"
                type="color"
                value={settings.brand_color}
                onChange={(e) => setSettings((s) => ({ ...s, brand_color: e.target.value }))}
                className="h-9 w-12 cursor-pointer rounded-control border border-line p-1"
              />
              <input
                value={settings.brand_color}
                onChange={(e) => setSettings((s) => ({ ...s, brand_color: e.target.value }))}
                pattern="#[0-9a-fA-F]{6}"
                className="w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
            </div>
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="property-address" className="block text-xs font-medium text-ink-2">
              Address (optional)
            </label>
            <textarea
              id="property-address"
              value={settings.address || ''}
              onChange={(e) => setSettings((s) => ({ ...s, address: e.target.value }))}
              rows={2}
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            />
          </div>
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
