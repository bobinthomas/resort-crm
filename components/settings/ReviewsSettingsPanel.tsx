'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ExternalLink } from 'lucide-react'
import { renderTemplate, type TenantSettings } from '@/lib/settings'
import { MESSAGE_MAX_LENGTH, isValidGoogleReviewUrl } from '@/lib/review-requests'

const SAMPLE_VARS = {
  name: 'Priya',
  tenant_name: 'Backwater Retreat',
  review_link: 'https://stay.example.com/r/x7k2Pq9a',
}

const PLACEHOLDERS = ['name', 'tenant_name', 'review_link']

const POLICY_NOTE =
  'Ask every guest the same way. Do not offer discounts or gifts for reviews, and do not ask for a good rating. Google removes reviews and can restrict profiles that do.'

function ReviewTemplateField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-2">
        {label}
      </label>
      <textarea
        id={id}
        value={value}
        maxLength={MESSAGE_MAX_LENGTH}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="mt-1.5 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
      />
      <div className="mt-1.5 flex flex-wrap gap-1">
        {PLACEHOLDERS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onChange(`${value}{${p}}`)}
            className="rounded-full border border-line bg-line-2/60 px-2 py-0.5 text-[11px] font-medium text-ink-2 hover:bg-line-2"
          >
            {`{${p}}`}
          </button>
        ))}
      </div>
      <p className="mt-1.5 rounded-md bg-brand-tint/60 px-2.5 py-1.5 text-xs text-ink-2">
        <span className="font-medium text-ink">Preview: </span>
        {renderTemplate(value, SAMPLE_VARS)}
        {value.includes('{review_link}') ? '' : ` ${SAMPLE_VARS.review_link}`}
      </p>
    </div>
  )
}

export function ReviewsSettingsPanel({ initialSettings }: { initialSettings: TenantSettings }) {
  const router = useRouter()
  const [s, setS] = useState(initialSettings)
  const [url, setUrl] = useState(initialSettings.google_review_url ?? '')
  const [saving, setSaving] = useState(false)

  const urlOk = !url.trim() || isValidGoogleReviewUrl(url)

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    if (!urlOk) {
      toast.error('Use the https review link from your Google Business Profile')
      return
    }
    setSaving(true)
    try {
      const res = await fetch('/api/settings/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reviews_enabled: s.reviews_enabled,
          google_review_url: url.trim() || null,
          review_request_template: s.review_request_template,
          review_nudge_template: s.review_nudge_template,
          review_nudge_after_days: s.review_nudge_after_days,
          review_close_after_days: s.review_close_after_days,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not save settings')
        return
      }
      setS(j)
      setUrl(j.google_review_url ?? '')
      toast.success('Saved')
      router.refresh()
    } finally {
      setSaving(false)
    }
  }

  const dayInput = (field: 'review_nudge_after_days' | 'review_close_after_days', id: string) => (
    <input
      id={id}
      type="number"
      min={1}
      max={30}
      step={1}
      value={s[field]}
      onChange={(e) => setS((x) => ({ ...x, [field]: Number(e.target.value) }))}
      className="w-20 rounded-control border border-line px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
    />
  )

  return (
    <form onSubmit={(e) => void handleSave(e)} className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-sm font-semibold text-ink">Google review requests</h2>
            <p className="mt-1 text-xs text-ink-2">
              Off hides the Reviews page, the profile button, the stays star and the digest lines. Earlier requests are kept, and links already sent keep working.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={s.reviews_enabled}
              onChange={(e) => setS((x) => ({ ...x, reviews_enabled: e.target.checked }))}
            />
            On
          </label>
        </div>

        <div className="mt-4">
          <label htmlFor="google-review-url" className="block text-xs font-medium text-ink-2">
            Google review link
          </label>
          <p className="mt-0.5 text-xs text-ink-3">In your Google Business Profile, choose Ask for reviews and copy the link.</p>
          <div className="mt-1.5 flex gap-2">
            <input
              id="google-review-url"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              placeholder="https://g.page/r/…/review"
              className={`flex-1 rounded-control border px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand ${urlOk ? 'border-line' : 'border-red-400'}`}
            />
            <button
              type="button"
              disabled={!url.trim() || !urlOk}
              onClick={() => window.open(url.trim(), '_blank', 'noopener,noreferrer')}
              className="inline-flex items-center gap-1 rounded-control border border-line px-3 py-2 text-xs font-medium text-ink hover:bg-line-2 disabled:opacity-50"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Test link
            </button>
          </div>
          {!urlOk ? (
            <p className="mt-1 text-xs text-red-600">Use an https link on g.page, search.google.com, www.google.com or maps.app.goo.gl.</p>
          ) : null}
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Messages</h2>
        <p className="mt-1 text-xs text-ink-2">Staff can edit a message before each send. The tracked link is added automatically if {'{review_link}'} is removed.</p>
        <div className="mt-4 space-y-4">
          <ReviewTemplateField
            id="tpl-review-request"
            label="Request message"
            value={s.review_request_template}
            onChange={(v) => setS((x) => ({ ...x, review_request_template: v }))}
          />
          <ReviewTemplateField
            id="tpl-review-nudge"
            label="Nudge message"
            value={s.review_nudge_template}
            onChange={(v) => setS((x) => ({ ...x, review_nudge_template: v }))}
          />
          <p className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">{POLICY_NOTE}</p>
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Timing</h2>
        <p className="mt-1 text-xs text-ink-2">Whole days of 24 hours. Changes apply to open requests at once.</p>
        <div className="mt-4 flex flex-wrap gap-6">
          <label htmlFor="nudge-after" className="flex items-center gap-2 text-sm text-ink">
            Nudge after {dayInput('review_nudge_after_days', 'nudge-after')} days
          </label>
          <label htmlFor="close-after" className="flex items-center gap-2 text-sm text-ink">
            Close after nudge {dayInput('review_close_after_days', 'close-after')} days
          </label>
        </div>
      </section>

      <button
        type="submit"
        disabled={saving || !urlOk}
        className="rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
      >
        {saving ? 'Saving…' : 'Save changes'}
      </button>
    </form>
  )
}
