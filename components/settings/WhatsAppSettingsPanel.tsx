'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Plus, Trash2 } from 'lucide-react'
import { renderTemplate, type TenantSettings, type QuickReplyTemplate } from '@/lib/settings'
import type { TenantAppSettings } from '@/lib/tenant-settings'

const SAMPLE_VARS = {
  name: 'Priya',
  tenant_name: 'Backwater Retreat',
  interest: 'Garden View Cottage',
  time: '4:30 PM',
  date: 'Fri, 25 Jul',
  date_range: '25–27 Jul',
}

type SettingsWithApp = TenantSettings & { app: TenantAppSettings }

function TemplateField({
  id,
  label,
  hint,
  placeholders,
  value,
  onChange,
}: {
  id: string
  label: string
  hint: string
  placeholders: string[]
  value: string
  onChange: (v: string) => void
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-2">
        {label}
      </label>
      <p className="mt-0.5 text-xs text-ink-3">{hint}</p>
      <textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={3}
        className="mt-1.5 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
      />
      <div className="mt-1.5 flex flex-wrap gap-1">
        {placeholders.map((p) => (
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
      </p>
    </div>
  )
}

function TextInput({
  id,
  label,
  hint,
  value,
  onChange,
  placeholder,
  type = 'text',
}: {
  id: string
  label: string
  hint?: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-ink-2">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
      />
      {hint ? <p className="mt-1 text-xs text-ink-3">{hint}</p> : null}
    </div>
  )
}

export function WhatsAppSettingsPanel({ initialSettings }: { initialSettings: SettingsWithApp }) {
  const router = useRouter()
  const [settings, setSettings] = useState(initialSettings)
  const [saving, setSaving] = useState(false)
  const app = settings.app

  function patchApp(patch: Partial<TenantAppSettings>) {
    setSettings((s) => ({ ...s, app: { ...s.app, ...patch } }))
  }

  function updateQuickReply(index: number, patch: Partial<QuickReplyTemplate>) {
    setSettings((s) => ({
      ...s,
      quick_reply_templates: s.quick_reply_templates.map((t, i) => (i === index ? { ...t, ...patch } : t)),
    }))
  }

  function addQuickReply() {
    setSettings((s) => ({
      ...s,
      quick_reply_templates: [
        ...s.quick_reply_templates,
        { id: crypto.randomUUID(), label: 'New message', body: 'Hi {name}, ' },
      ],
    }))
  }

  function removeQuickReply(index: number) {
    setSettings((s) => ({ ...s, quick_reply_templates: s.quick_reply_templates.filter((_, i) => i !== index) }))
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/settings/tenant', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reminder_template: settings.reminder_template,
          confirmation_template: settings.confirmation_template,
          widget_message_template: settings.widget_message_template,
          quick_reply_templates: settings.quick_reply_templates,
          app: {
            business_name: app.business_name,
            sender_email: app.sender_email,
            sender_name: app.sender_name,
            app_url: app.app_url,
            whatsapp_language_code: app.whatsapp_language_code,
            wa_template_reminder: app.wa_template_reminder,
            wa_template_confirmation: app.wa_template_confirmation,
            wa_template_review: app.wa_template_review,
            wa_template_review_nudge: app.wa_template_review_nudge,
            wa_template_campaign_default: app.wa_template_campaign_default,
            campaign_daily_cap: app.campaign_daily_cap,
            campaign_window_start: app.campaign_window_start,
            campaign_window_end: app.campaign_window_end,
          },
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
        <h2 className="text-sm font-semibold text-ink">Sender identity</h2>
        <p className="mt-1 text-xs text-ink-2">
          Used for campaign emails, WhatsApp templates and links in messages. Secrets (WhatsApp token, Resend key, OpenAI
          key) stay in Worker secrets.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextInput
            id="app-business-name"
            label="Business name (messages)"
            value={app.business_name}
            onChange={(v) => patchApp({ business_name: v })}
            placeholder={settings.name}
          />
          <TextInput
            id="app-app-url"
            label="App URL"
            value={app.app_url}
            onChange={(v) => patchApp({ app_url: v })}
            placeholder="https://resortflow.yourname.workers.dev"
            hint="Used in unsubscribe and tracking links."
          />
          <TextInput
            id="app-sender-email"
            label="Sender email (Resend verified domain)"
            type="email"
            value={app.sender_email}
            onChange={(v) => patchApp({ sender_email: v })}
            placeholder="stay@yourresort.com"
          />
          <TextInput
            id="app-sender-name"
            label="Sender name"
            value={app.sender_name}
            onChange={(v) => patchApp({ sender_name: v })}
            placeholder={settings.name}
          />
          <TextInput
            id="app-wa-lang"
            label="WhatsApp template language code"
            value={app.whatsapp_language_code}
            onChange={(v) => patchApp({ whatsapp_language_code: v })}
            placeholder="en"
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Approved WhatsApp templates</h2>
        <p className="mt-1 text-xs text-ink-2">
          Meta template names for outbound utility messages. Leave blank to send plain text (only works inside the 24-hour
          service window). Submit templates in Meta Business Manager and paste the exact approved names here.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <TextInput
            id="wa-tpl-reminder"
            label="Stay reminder template"
            value={app.wa_template_reminder}
            onChange={(v) => patchApp({ wa_template_reminder: v })}
            placeholder="stay_reminder"
            hint="Variables: {{1}} name, {{2}} property, {{3}} date"
          />
          <TextInput
            id="wa-tpl-confirm"
            label="Stay confirmation template"
            value={app.wa_template_confirmation}
            onChange={(v) => patchApp({ wa_template_confirmation: v })}
            placeholder="stay_confirmation"
            hint="Variables: {{1}} name, {{2}} property, {{3}} dates"
          />
          <TextInput
            id="wa-tpl-review"
            label="Review request template"
            value={app.wa_template_review}
            onChange={(v) => patchApp({ wa_template_review: v })}
            placeholder="review_request"
          />
          <TextInput
            id="wa-tpl-review-nudge"
            label="Review nudge template"
            value={app.wa_template_review_nudge}
            onChange={(v) => patchApp({ wa_template_review_nudge: v })}
            placeholder="review_nudge"
          />
          <TextInput
            id="wa-tpl-campaign"
            label="Default campaign template"
            value={app.wa_template_campaign_default}
            onChange={(v) => patchApp({ wa_template_campaign_default: v })}
            placeholder="season_offer"
            hint="Used when a creative has no template name of its own."
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Controlled campaign sending</h2>
        <p className="mt-1 text-xs text-ink-2">
          The cron worker sends queued campaign recipients in small batches, only inside the send window (IST).
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <TextInput
            id="app-daily-cap"
            label="Daily cap per property"
            type="number"
            value={String(app.campaign_daily_cap)}
            onChange={(v) => patchApp({ campaign_daily_cap: Math.max(1, Math.min(500, Number(v) || 30)) })}
            hint="Default 30/day across both channels."
          />
          <TextInput
            id="app-window-start"
            label="Send window starts (IST hour)"
            type="number"
            value={String(app.campaign_window_start)}
            onChange={(v) => patchApp({ campaign_window_start: Math.max(0, Math.min(24, Number(v) || 9)) })}
          />
          <TextInput
            id="app-window-end"
            label="Send window ends (IST hour)"
            type="number"
            value={String(app.campaign_window_end)}
            onChange={(v) => patchApp({ campaign_window_end: Math.max(0, Math.min(24, Number(v) || 20)) })}
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Transactional messages</h2>
        <p className="mt-1 text-xs text-ink-2">Sent by the stay reminder cron and booking confirmations.</p>
        <div className="mt-4 space-y-4">
          <TemplateField
            id="tpl-reminder"
            label="Stay reminder"
            hint="Plain-text fallback for the day-before and day-of reminder."
            placeholders={['name', 'tenant_name', 'date']}
            value={settings.reminder_template}
            onChange={(v) => setSettings((s) => ({ ...s, reminder_template: v }))}
          />
          <TemplateField
            id="tpl-confirmation"
            label="Stay confirmation"
            hint="Sent when a stay is confirmed."
            placeholders={['name', 'tenant_name', 'date_range']}
            value={settings.confirmation_template}
            onChange={(v) => setSettings((s) => ({ ...s, confirmation_template: v }))}
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Website enquiry message</h2>
        <p className="mt-1 text-xs text-ink-2">
          Pre-filled into WhatsApp when a visitor submits the floating widget on your website.
        </p>
        <div className="mt-4">
          <TemplateField
            id="tpl-widget"
            label="Enquiry message"
            hint=""
            placeholders={['name', 'interest']}
            value={settings.widget_message_template}
            onChange={(v) => setSettings((s) => ({ ...s, widget_message_template: v }))}
          />
        </div>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">Quick-reply templates</h2>
            <p className="mt-1 text-xs text-ink-2">One-tap messages staff can send from an enquiry or guest&apos;s WhatsApp menu.</p>
          </div>
          <button
            type="button"
            onClick={addQuickReply}
            className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line-2"
          >
            <Plus className="h-3.5 w-3.5" /> Add
          </button>
        </div>
        <div className="mt-4 space-y-3">
          {settings.quick_reply_templates.map((t, i) => (
            <div key={t.id} className="rounded-lg border border-line p-3">
              <div className="flex items-center gap-2">
                <input
                  value={t.label}
                  onChange={(e) => updateQuickReply(i, { label: e.target.value })}
                  placeholder="Label"
                  className="flex-1 rounded-control border border-line px-2.5 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-brand"
                />
                <button
                  type="button"
                  onClick={() => removeQuickReply(i)}
                  className="rounded-md p-1.5 text-red-600 hover:bg-red-50"
                  title="Remove"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
              <textarea
                value={t.body}
                onChange={(e) => updateQuickReply(i, { body: e.target.value })}
                rows={2}
                className="mt-2 w-full rounded-control border border-line px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              />
              <p className="mt-1 text-xs text-ink-3">Preview: {renderTemplate(t.body, SAMPLE_VARS)}</p>
            </div>
          ))}
          {settings.quick_reply_templates.length === 0 ? (
            <p className="text-sm text-ink-3">No quick-reply templates yet.</p>
          ) : null}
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
