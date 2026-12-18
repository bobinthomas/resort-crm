'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import Link from 'next/link'
import { toast } from 'sonner'
import { Image as ImageIcon, Plus, Trash2, Upload, X, Megaphone, Pencil } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { CampaignCreative } from '@/types'

type Creative = CampaignCreative & { media_url?: string | null; media_public_url?: string | null }

const SEASON_TAGS = ['Onam', 'Christmas', 'Summer', 'Long Weekend', 'New Year', 'Monsoon', 'Other']
const CHANNELS: Array<{ value: 'whatsapp' | 'email' | 'both'; label: string }> = [
  { value: 'both', label: 'WhatsApp + Email' },
  { value: 'whatsapp', label: 'WhatsApp' },
  { value: 'email', label: 'Email' },
]

const emptyForm = {
  title: '',
  season_tag: '',
  channel: 'both' as 'whatsapp' | 'email' | 'both',
  subject_template: '',
  body_template: '',
  wa_template_name: '',
}

export function CreativeLibrary() {
  const [creatives, setCreatives] = useState<Creative[]>([])
  const [loading, setLoading] = useState(true)
  const [seasonFilter, setSeasonFilter] = useState('all')
  const [channelFilter, setChannelFilter] = useState('all')
  const [formOpen, setFormOpen] = useState(false)
  const [editId, setEditId] = useState<string | null>(null)
  const [form, setForm] = useState(emptyForm)
  const [file, setFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/creatives')
      const j = await res.json().catch(() => ({}))
      if (res.ok) setCreatives(j.creatives ?? [])
    } catch {
      toast.error('Could not load creatives')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  const seasons = useMemo(() => {
    const set = new Set<string>()
    for (const c of creatives) if (c.season_tag) set.add(c.season_tag)
    return Array.from(set).sort()
  }, [creatives])

  const filtered = useMemo(
    () =>
      creatives.filter(
        (c) =>
          (seasonFilter === 'all' || c.season_tag === seasonFilter) &&
          (channelFilter === 'all' || c.channel === channelFilter || c.channel === 'both')
      ),
    [creatives, seasonFilter, channelFilter]
  )

  function openNew() {
    setEditId(null)
    setForm(emptyForm)
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
    setFormOpen(true)
  }

  function openEdit(c: Creative) {
    setEditId(c.id)
    setForm({
      title: c.title,
      season_tag: c.season_tag ?? '',
      channel: c.channel,
      subject_template: c.subject_template ?? '',
      body_template: c.body_template ?? '',
      wa_template_name: c.wa_template_name ?? '',
    })
    setFile(null)
    if (fileRef.current) fileRef.current.value = ''
    setFormOpen(true)
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!form.title.trim()) {
      toast.error('Title is required')
      return
    }
    setSaving(true)
    try {
      let res: Response
      if (editId) {
        res = await fetch(`/api/creatives/${editId}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: form.title.trim(),
            season_tag: form.season_tag.trim() || null,
            channel: form.channel,
            subject_template: form.subject_template.trim() || null,
            body_template: form.body_template.trim() || null,
            wa_template_name: form.wa_template_name.trim() || null,
          }),
        })
      } else {
        const fd = new FormData()
        fd.append('title', form.title.trim())
        fd.append('season_tag', form.season_tag.trim())
        fd.append('channel', form.channel)
        fd.append('subject_template', form.subject_template.trim())
        fd.append('body_template', form.body_template.trim())
        fd.append('wa_template_name', form.wa_template_name.trim())
        if (file) fd.append('file', file)
        if (file) {
          res = await fetch('/api/creatives/upload', { method: 'POST', body: fd })
        } else {
          res = await fetch('/api/creatives', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              title: form.title.trim(),
              season_tag: form.season_tag.trim() || null,
              channel: form.channel,
              subject_template: form.subject_template.trim() || null,
              body_template: form.body_template.trim() || null,
              wa_template_name: form.wa_template_name.trim() || null,
            }),
          })
        }
      }
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not save creative')
        return
      }
      toast.success(editId ? 'Creative updated' : 'Creative added')
      setFormOpen(false)
      await load()
    } finally {
      setSaving(false)
    }
  }

  async function remove(c: Creative) {
    if (!confirm(`Delete creative "${c.title}"?`)) return
    const res = await fetch(`/api/creatives/${c.id}`, { method: 'DELETE' })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(j.error || 'Could not delete')
      return
    }
    toast.success('Creative deleted')
    await load()
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Creative Library</h1>
          <p className="text-sm text-ink-2 mt-1">
            Reusable posters, email templates and approved WhatsApp template names — filter by season and reuse in any campaign.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" /> New creative
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSeasonFilter('all')}
          className={cn(
            'rounded-full px-3 py-1 text-xs font-semibold',
            seasonFilter === 'all' ? 'bg-brand text-white' : 'border border-line bg-white text-ink-2 hover:bg-line-2'
          )}
        >
          All seasons
        </button>
        {seasons.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setSeasonFilter(s)}
            className={cn(
              'rounded-full px-3 py-1 text-xs font-semibold',
              seasonFilter === s ? 'bg-brand text-white' : 'border border-line bg-white text-ink-2 hover:bg-line-2'
            )}
          >
            {s}
          </button>
        ))}
        <select
          value={channelFilter}
          onChange={(e) => setChannelFilter(e.target.value)}
          aria-label="Filter by channel"
          className="ml-auto rounded-control border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink-2"
        >
          <option value="all">All channels</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="email">Email</option>
        </select>
      </div>

      {loading ? (
        <div className="h-48 animate-pulse rounded-panel border border-line-2 bg-line-2" />
      ) : filtered.length === 0 ? (
        <div className="rounded-panel border border-dashed border-line-2 bg-white p-12 text-center">
          <ImageIcon className="mx-auto h-8 w-8 text-ink-3" />
          <h2 className="mt-3 text-lg font-semibold text-ink">No creatives yet</h2>
          <p className="mt-1 text-sm text-ink-2">Upload a poster image and write the message — or add an approved WhatsApp template name.</p>
          <button
            type="button"
            onClick={openNew}
            className="mt-4 inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" /> Add creative
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => (
            <article key={c.id} className="flex flex-col overflow-hidden rounded-panel border border-line-2 bg-white">
              {c.media_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={c.media_url} alt={c.title} className="h-36 w-full object-cover" />
              ) : (
                <div className="grid h-36 w-full place-items-center bg-line-2 text-ink-3">
                  <ImageIcon className="h-8 w-8" />
                </div>
              )}
              <div className="flex flex-1 flex-col gap-2 p-4 text-sm">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-ink">{c.title}</h3>
                  <span className="shrink-0 rounded-full bg-line-2 px-2 py-0.5 text-[10px] font-semibold uppercase text-ink-2">
                    {c.channel}
                  </span>
                </div>
                {c.season_tag && (
                  <span className="self-start rounded-full bg-brand-tint px-2 py-0.5 text-[11px] font-semibold text-brand-deep">
                    {c.season_tag}
                  </span>
                )}
                {c.subject_template && <p className="text-xs text-ink-2">Subject: {c.subject_template}</p>}
                {c.body_template && <p className="line-clamp-3 text-xs text-ink-2 whitespace-pre-wrap">{c.body_template}</p>}
                {c.wa_template_name && (
                  <p className="text-[11px] text-ink-3">WA template: <span className="font-mono">{c.wa_template_name}</span></p>
                )}

                <div className="mt-auto flex items-center gap-2 pt-2">
                  <Link
                    href={`/campaigns?creative=${c.id}`}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-control bg-brand px-3 py-2 text-xs font-semibold text-white hover:bg-brand-deep"
                  >
                    <Megaphone className="h-3.5 w-3.5" /> Use in campaign
                  </Link>
                  <button
                    type="button"
                    onClick={() => openEdit(c)}
                    className="rounded-control border border-line p-2 text-ink-2 hover:bg-line-2"
                    title="Edit"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void remove(c)}
                    className="rounded-control border border-line p-2 text-rose-600 hover:bg-rose-50"
                    title="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Add / edit modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => void submit(e)}
            className="flex max-h-[calc(100dvh-2rem)] w-full max-w-lg flex-col rounded-xl bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <h2 className="text-base font-bold text-ink">{editId ? 'Edit creative' : 'New creative'}</h2>
              <button type="button" onClick={() => setFormOpen(false)} className="rounded p-1 text-ink-3 hover:text-ink" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-4 text-sm">
              <div>
                <label htmlFor="cr-title" className="block text-xs font-medium text-ink-2">
                  Title *
                </label>
                <input
                  id="cr-title"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. Onam special — poolside villa"
                  required
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cr-season" className="block text-xs font-medium text-ink-2">
                    Season tag
                  </label>
                  <input
                    id="cr-season"
                    list="cr-season-list"
                    value={form.season_tag}
                    onChange={(e) => setForm((f) => ({ ...f, season_tag: e.target.value }))}
                    placeholder="Onam"
                    className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                  />
                  <datalist id="cr-season-list">
                    {SEASON_TAGS.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label htmlFor="cr-channel" className="block text-xs font-medium text-ink-2">
                    Channel
                  </label>
                  <select
                    id="cr-channel"
                    value={form.channel}
                    onChange={(e) => setForm((f) => ({ ...f, channel: e.target.value as typeof form.channel }))}
                    className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                  >
                    {CHANNELS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {!editId && (
                <div>
                  <label htmlFor="cr-file" className="block text-xs font-medium text-ink-2">
                    Poster / image (optional, PNG/JPEG/WebP/GIF, up to 5MB)
                  </label>
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      ref={fileRef}
                      id="cr-file"
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/gif"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                      className="block w-full text-xs text-ink-2 file:mr-3 file:rounded-control file:border-0 file:bg-line-2 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-ink"
                    />
                    <Upload className="h-4 w-4 shrink-0 text-ink-3" />
                  </div>
                </div>
              )}

              {form.channel !== 'whatsapp' && (
                <div>
                  <label htmlFor="cr-subject" className="block text-xs font-medium text-ink-2">
                    Email subject
                  </label>
                  <input
                    id="cr-subject"
                    value={form.subject_template}
                    onChange={(e) => setForm((f) => ({ ...f, subject_template: e.target.value }))}
                    placeholder="Your Onam escape at {{tenant_name}}"
                    className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label htmlFor="cr-body" className="block text-xs font-medium text-ink-2">
                  Message body (placeholders: {'{{name}}'}, {'{{first_name}}'}, {'{{tenant_name}}'})
                </label>
                <textarea
                  id="cr-body"
                  value={form.body_template}
                  onChange={(e) => setForm((f) => ({ ...f, body_template: e.target.value }))}
                  rows={5}
                  placeholder={`Hi {{first_name}}, celebrate Onam with us — a special long-weekend stay awaits at {{tenant_name}}.`}
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label htmlFor="cr-wa" className="block text-xs font-medium text-ink-2">
                  Approved WhatsApp template name (optional — falls back to the default in Settings)
                </label>
                <input
                  id="cr-wa"
                  value={form.wa_template_name}
                  onChange={(e) => setForm((f) => ({ ...f, wa_template_name: e.target.value }))}
                  placeholder="onam_offer"
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-line-2"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
              >
                {saving ? 'Saving…' : editId ? 'Save changes' : 'Add creative'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
