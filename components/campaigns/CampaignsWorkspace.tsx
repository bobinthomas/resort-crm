'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Megaphone,
  Plus,
  X,
  Users,
  Image as ImageIcon,
  Eye,
  Send,
  Pause,
  Trash2,
  BarChart3,
  ArrowRight,
  Mail,
  MessageCircle,
  CheckCircle2,
  Clock,
} from 'lucide-react'
import { cn, GUEST_TYPE_LABELS } from '@/lib/utils'
import type { Campaign, CampaignChannel, CampaignCreative, GuestType, SavedSegment, SegmentFilter } from '@/types'

type CampaignStats = {
  total: number
  queued: number
  sent: number
  delivered: number
  engaged: number
  replied: number
  followup_created: number
  failed: number
  opted_out: number
}

type CampaignRow = Campaign & {
  creative_title?: string | null
  segment_name?: string | null
  stats: CampaignStats
}

type Creative = CampaignCreative & { media_url?: string | null; media_public_url?: string | null }
type Segment = SavedSegment & { filter_json: SegmentFilter }
type TagRow = { id: string; name: string; category?: string | null; guest_count: number }

type PreviewResponse = {
  count: number
  ready_count: number
  blocked_count: number
  sample?: Array<{ id: string; name: string; phone: string; email?: string | null; tags?: string[] }>
}

type ReportResponse = {
  campaign: Campaign
  creative: Creative | null
  stats: CampaignStats
  funnel: Array<{ key: string; label: string; count: number }>
  recipients: Array<{
    id: string
    guest_name?: string | null
    channel_address: string
    status: string
    error_reason?: string | null
    sent_at?: string | null
    delivered_at?: string | null
    opened_at?: string | null
    clicked_at?: string | null
    replied_at?: string | null
    followup_enquiry_id?: string | null
  }>
}

const STATUS_STYLE: Record<string, string> = {
  draft: 'bg-slate-100 text-slate-700',
  scheduled: 'bg-sky-50 text-sky-700',
  sending: 'bg-amber-50 text-amber-700',
  completed: 'bg-emerald-50 text-emerald-700',
  paused: 'bg-rose-50 text-rose-700',
}

const RECIPIENT_STYLE: Record<string, string> = {
  queued: 'bg-slate-100 text-slate-600',
  sent: 'bg-sky-50 text-sky-700',
  delivered: 'bg-indigo-50 text-indigo-700',
  read: 'bg-emerald-50 text-emerald-700',
  failed: 'bg-rose-50 text-rose-700',
  opted_out: 'bg-gray-200 text-gray-600',
}

const EMPTY_FILTER: SegmentFilter = { tags: [], guest_type: '', opt_in: '', stayed_before: false }

function filterSummary(filter: SegmentFilter): string {
  const parts: string[] = []
  if (filter.tags?.length) parts.push(`Tags: ${filter.tags.join(', ')}`)
  if (filter.guest_type) parts.push(GUEST_TYPE_LABELS[filter.guest_type] ?? filter.guest_type)
  if (filter.opt_in) parts.push(filter.opt_in === 'whatsapp' ? 'WhatsApp opt-in' : 'Email opt-in')
  if (filter.stayed_before) parts.push('Has stayed before')
  if (filter.last_stay_before) parts.push(`Last stay before ${filter.last_stay_before}`)
  if (filter.last_stay_after) parts.push(`Last stay after ${filter.last_stay_after}`)
  if (filter.created_after) parts.push(`Added after ${filter.created_after}`)
  return parts.length ? parts.join(' · ') : 'All guests'
}

function ChannelBadge({ channel }: { channel: CampaignChannel }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold',
        channel === 'whatsapp' ? 'bg-emerald-50 text-emerald-700' : 'bg-sky-50 text-sky-700'
      )}
    >
      {channel === 'whatsapp' ? <MessageCircle className="h-3 w-3" /> : <Mail className="h-3 w-3" />}
      {channel === 'whatsapp' ? 'WhatsApp' : 'Email'}
    </span>
  )
}

function StepDots({ step }: { step: number }) {
  const labels = ['Audience', 'Creative', 'Preview', 'Schedule / Send']
  return (
    <ol className="flex flex-wrap items-center gap-2 text-xs">
      {labels.map((label, i) => {
        const n = i + 1
        return (
          <li key={label} className="flex items-center gap-2">
            <span
              className={cn(
                'flex h-6 w-6 items-center justify-center rounded-full font-bold',
                n === step ? 'bg-brand text-white' : n < step ? 'bg-emerald-100 text-emerald-700' : 'bg-line-2 text-ink-2'
              )}
            >
              {n < step ? '✓' : n}
            </span>
            <span className={cn('font-semibold', n === step ? 'text-ink' : 'text-ink-2')}>{label}</span>
            {n < labels.length ? <ArrowRight className="h-3.5 w-3.5 text-ink-3" /> : null}
          </li>
        )
      })}
    </ol>
  )
}

export function CampaignsWorkspace() {
  const searchParams = useSearchParams()
  const [campaigns, setCampaigns] = useState<CampaignRow[]>([])
  const [creatives, setCreatives] = useState<Creative[]>([])
  const [segments, setSegments] = useState<Segment[]>([])
  const [tags, setTags] = useState<TagRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [report, setReport] = useState<ReportResponse | null>(null)

  // Wizard state
  const [wizardOpen, setWizardOpen] = useState(false)
  const [step, setStep] = useState(1)
  const [channel, setChannel] = useState<CampaignChannel>('whatsapp')
  const [audienceMode, setAudienceMode] = useState<'segment' | 'filter'>('segment')
  const [segmentId, setSegmentId] = useState('')
  const [filter, setFilter] = useState<SegmentFilter>({ ...EMPTY_FILTER, opt_in: 'whatsapp' })
  const [saveSegmentName, setSaveSegmentName] = useState('')
  const [creativeId, setCreativeId] = useState('')
  const [campaignName, setCampaignName] = useState('')
  const [dailyCap, setDailyCap] = useState('30')
  const [scheduledAt, setScheduledAt] = useState('')
  const [preview, setPreview] = useState<PreviewResponse | null>(null)
  const [previewLoading, setPreviewLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [sendMode, setSendMode] = useState<'draft' | 'send'>('send')

  const load = useCallback(async () => {
    try {
      const [cRes, crRes, sRes, tRes] = await Promise.all([
        fetch('/api/campaigns'),
        fetch('/api/creatives'),
        fetch('/api/segments'),
        fetch('/api/tags'),
      ])
      if (cRes.ok) setCampaigns((await cRes.json()).campaigns ?? [])
      if (crRes.ok) setCreatives((await crRes.json()).creatives ?? [])
      if (sRes.ok) setSegments((await sRes.json()).segments ?? [])
      if (tRes.ok) setTags((await tRes.json()).tags ?? [])
    } catch {
      toast.error('Could not load campaigns')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  // Deep link from Creative Library: /campaigns?creative=<id> opens the wizard on
  // step 1 with that creative pre-selected, so the audience is chosen first.
  useEffect(() => {
    const creativeParam = searchParams.get('creative')
    if (!creativeParam || loading) return
    const linked = creatives.find((c) => c.id === creativeParam)
    if (!linked) return
    openWizard()
    if (linked.channel === 'email') {
      setChannel('email')
      setFilter((f) => ({ ...f, opt_in: 'email' }))
    }
    setCreativeId(linked.id)
    setCampaignName(`Campaign ${new Date().toLocaleDateString('en-IN')}`)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loading])

  // Live audience preview (debounced)
  useEffect(() => {
    if (!wizardOpen) return
    const t = setTimeout(async () => {
      setPreviewLoading(true)
      try {
        const p = new URLSearchParams()
        p.set('channel', channel)
        if (audienceMode === 'segment' && segmentId) p.set('segment_id', segmentId)
        else if (filter && Object.keys(filter).length) p.set('filter', JSON.stringify(filter))
        const res = await fetch(`/api/segments/preview?${p.toString()}`)
        if (res.ok) setPreview(await res.json())
        else setPreview(null)
      } catch {
        setPreview(null)
      } finally {
        setPreviewLoading(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [wizardOpen, channel, audienceMode, segmentId, filter])

  const activeFilter: SegmentFilter = useMemo(() => {
    if (audienceMode === 'segment' && segmentId) {
      return segments.find((s) => s.id === segmentId)?.filter_json ?? {}
    }
    return filter
  }, [audienceMode, segmentId, segments, filter])

  const selectedCreative = useMemo(() => creatives.find((c) => c.id === creativeId) ?? null, [creatives, creativeId])

  const compatibleCreatives = useMemo(
    () => creatives.filter((c) => c.channel === channel || c.channel === 'both'),
    [creatives, channel]
  )

  function openWizard() {
    setStep(1)
    setChannel('whatsapp')
    setAudienceMode('segment')
    setSegmentId('')
    setFilter({ ...EMPTY_FILTER, opt_in: 'whatsapp' })
    setSaveSegmentName('')
    setCreativeId('')
    setCampaignName('')
    setDailyCap('30')
    setScheduledAt('')
    setPreview(null)
    setSendMode('send')
    setWizardOpen(true)
  }

  function changeChannel(next: CampaignChannel) {
    setChannel(next)
    setFilter((f) => ({ ...f, opt_in: next }))
    if (selectedCreative && selectedCreative.channel !== 'both' && selectedCreative.channel !== next) {
      setCreativeId('')
    }
  }

  function toggleFilterTag(name: string) {
    setFilter((f) => {
      const cur = f.tags ?? []
      return { ...f, tags: cur.includes(name) ? cur.filter((t) => t !== name) : [...cur, name] }
    })
  }

  function setFilterField<K extends keyof SegmentFilter>(key: K, value: SegmentFilter[K]) {
    setFilter((f) => ({ ...f, [key]: value }))
  }

  async function ensureAudienceSegment(): Promise<string | null> {
    if (audienceMode === 'segment') {
      if (!segmentId) {
        toast.error('Choose a saved segment or build a new audience')
        return null
      }
      return segmentId
    }
    const name = saveSegmentName.trim() || `Audience ${new Date().toLocaleDateString('en-IN')}`
    const res = await fetch('/api/segments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, filter }),
    })
    const j = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(j.error || 'Could not save the audience')
      return null
    }
    setSegments((s) => [j.segment, ...s])
    setSegmentId(j.segment.id)
    setAudienceMode('segment')
    toast.success(`Audience saved as "${name}"`)
    return j.segment.id as string
  }

  async function nextFromAudience() {
    const id = await ensureAudienceSegment()
    if (!id) return
    setStep(2)
  }

  async function submitCampaign() {
    if (!campaignName.trim()) {
      toast.error('Give the campaign a name')
      return
    }
    if (!creativeId) {
      toast.error('Pick a creative from the library')
      return
    }
    const cap = Number.parseInt(dailyCap, 10)
    if (!Number.isInteger(cap) || cap < 1 || cap > 500) {
      toast.error('Daily cap must be 1–500')
      return
    }
    const segId = await ensureAudienceSegment()
    if (!segId) return

    setSubmitting(true)
    try {
      const res = await fetch('/api/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: campaignName.trim(),
          channel,
          segment_id: segId,
          creative_id: creativeId,
          daily_cap: cap,
          scheduled_at: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not create campaign')
        return
      }
      const newId = j.campaign?.id as string

      if (sendMode === 'send' && newId) {
        const sRes = await fetch(`/api/campaigns/${newId}/send`, { method: 'POST' })
        const sj = await sRes.json().catch(() => ({}))
        if (!sRes.ok) {
          toast.error(`Draft saved, but sending was blocked: ${sj.error || 'unknown error'}`)
        } else {
          toast.success(
            sj.status === 'scheduled'
              ? `Campaign scheduled — ${sj.queued} queued, up to ${sj.remaining_today ?? 0} can go out today`
              : `Campaign started — ${sj.queued} queued, up to ${sj.remaining_today ?? 0} can go out today`
          )
        }
      } else {
        toast.success(`Draft saved (${j.queued} ready, ${j.blocked} blocked)`)
      }
      setWizardOpen(false)
      await load()
    } finally {
      setSubmitting(false)
    }
  }

  async function sendCampaign(row: CampaignRow) {
    setBusyId(row.id)
    try {
      const res = await fetch(`/api/campaigns/${row.id}/send`, { method: 'POST' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not send')
        return
      }
      toast.success(j.status === 'scheduled' ? 'Campaign scheduled' : `Sending started — ${j.queued} recipients queued`)
      await load()
    } finally {
      setBusyId(null)
    }
  }

  async function pauseCampaign(row: CampaignRow) {
    setBusyId(row.id)
    try {
      const res = await fetch(`/api/campaigns/${row.id}/pause`, { method: 'POST' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not pause')
        return
      }
      toast.success('Campaign paused')
      await load()
    } finally {
      setBusyId(null)
    }
  }

  async function deleteCampaign(row: CampaignRow) {
    if (!confirm(`Delete draft "${row.name}"?`)) return
    setBusyId(row.id)
    try {
      const res = await fetch(`/api/campaigns/${row.id}`, { method: 'DELETE' })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not delete')
        return
      }
      toast.success('Draft deleted')
      await load()
    } finally {
      setBusyId(null)
    }
  }

  async function openReport(row: CampaignRow) {
    setBusyId(row.id)
    try {
      const res = await fetch(`/api/campaigns/${row.id}/report`)
      const j = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(j.error || 'Could not load report')
        return
      }
      setReport(j)
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-ink">Campaigns</h1>
          <p className="text-sm text-ink-2 mt-1">
            Controlled outreach — up to your daily cap per day, inside the 9 AM–8 PM IST send window. Only guests who opted in
            are messaged.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Link
            href="/creatives"
            className="inline-flex items-center gap-2 rounded-control border border-line bg-white px-3 py-2 text-sm font-semibold text-ink hover:bg-line-2"
          >
            <ImageIcon className="h-4 w-4" /> Creative Library
          </Link>
          <button
            type="button"
            onClick={openWizard}
            className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" /> New campaign
          </button>
        </div>
      </div>

      {loading ? (
        <div className="h-40 animate-pulse rounded-panel border border-line-2 bg-line-2" />
      ) : campaigns.length === 0 ? (
        <div className="rounded-panel border border-dashed border-line-2 bg-white p-12 text-center">
          <Megaphone className="mx-auto h-8 w-8 text-ink-3" />
          <h2 className="mt-3 text-lg font-semibold text-ink">No campaigns yet</h2>
          <p className="mt-1 text-sm text-ink-2">
            Pick an audience from your guests, choose a creative, and send a small controlled batch.
          </p>
          <button
            type="button"
            onClick={openWizard}
            className="mt-4 inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
          >
            <Plus className="h-4 w-4" /> Create your first campaign
          </button>
        </div>
      ) : (
        <div className="overflow-hidden rounded-panel border border-line-2 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="border-b border-line-2 bg-line-2/40 text-left text-[11px] font-bold uppercase tracking-wide text-ink-2">
                  <th className="px-4 py-3">Campaign</th>
                  <th className="px-4 py-3">Audience &amp; creative</th>
                  <th className="px-4 py-3">Funnel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {campaigns.map((row) => (
                  <tr key={row.id} className="hover:bg-line-2/20">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{row.name}</div>
                      <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-2">
                        <ChannelBadge channel={row.channel} />
                        <span>cap {row.daily_cap}/day</span>
                        {row.scheduled_at ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {new Date(row.scheduled_at).toLocaleString('en-IN')}
                          </span>
                        ) : null}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-2">
                      <div className="font-medium text-ink">{row.segment_name || 'Audience'}</div>
                      <div className="truncate">{row.creative_title || 'No creative'}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-2">
                      <div className="flex flex-wrap gap-x-3 gap-y-1">
                        <span>Sent <b className="text-ink">{row.stats.sent}</b></span>
                        <span>Delivered <b className="text-ink">{row.stats.delivered}</b></span>
                        <span>Engaged <b className="text-ink">{row.stats.engaged}</b></span>
                        <span>Replied <b className="text-ink">{row.stats.replied}</b></span>
                        {row.stats.queued > 0 ? <span>Queued <b className="text-ink">{row.stats.queued}</b></span> : null}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', STATUS_STYLE[row.status] ?? 'bg-slate-100 text-slate-700')}>
                        {row.status}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openReport(row)}
                          disabled={busyId === row.id}
                          className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-line-2 disabled:opacity-50"
                        >
                          <BarChart3 className="h-3.5 w-3.5" /> Report
                        </button>
                        {(row.status === 'draft' || row.status === 'paused') && (
                          <button
                            type="button"
                            onClick={() => void sendCampaign(row)}
                            disabled={busyId === row.id}
                            className="inline-flex items-center gap-1 rounded-control bg-brand px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
                          >
                            <Send className="h-3.5 w-3.5" /> {row.status === 'paused' ? 'Resume' : 'Send'}
                          </button>
                        )}
                        {(row.status === 'scheduled' || row.status === 'sending') && (
                          <button
                            type="button"
                            onClick={() => void pauseCampaign(row)}
                            disabled={busyId === row.id}
                            className="inline-flex items-center gap-1 rounded-control border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-line-2 disabled:opacity-50"
                          >
                            <Pause className="h-3.5 w-3.5" /> Pause
                          </button>
                        )}
                        {row.status === 'draft' && (
                          <button
                            type="button"
                            onClick={() => void deleteCampaign(row)}
                            disabled={busyId === row.id}
                            className="rounded-control border border-line p-1.5 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                            title="Delete draft"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Saved segments summary */}
      {segments.length > 0 && (
        <section className="rounded-panel border border-line-2 bg-white p-4">
          <h2 className="text-sm font-semibold text-ink">Saved audiences</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {segments.map((s) => (
              <span key={s.id} className="inline-flex items-center gap-2 rounded-full border border-line bg-line-2/40 px-3 py-1 text-xs text-ink-2">
                <span className="font-semibold text-ink">{s.name}</span>
                <span>{filterSummary(s.filter_json)}</span>
              </span>
            ))}
          </div>
        </section>
      )}

      {/* ── Wizard modal ─────────────────────────────────────────────── */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-ink">New campaign</h2>
                <div className="mt-2">
                  <StepDots step={step} />
                </div>
              </div>
              <button type="button" onClick={() => setWizardOpen(false)} className="rounded p-1 text-ink-3 hover:text-ink" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 text-sm">
              {/* STEP 1: AUDIENCE */}
              {step === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wide text-ink-2">Channel</label>
                    <div className="mt-1.5 inline-flex rounded-control border border-line p-0.5">
                      {(['whatsapp', 'email'] as CampaignChannel[]).map((ch) => (
                        <button
                          key={ch}
                          type="button"
                          onClick={() => changeChannel(ch)}
                          className={cn(
                            'rounded-[6px] px-3 py-1.5 text-xs font-semibold capitalize',
                            channel === ch ? 'bg-brand text-white' : 'text-ink-2 hover:bg-line-2'
                          )}
                        >
                          {ch}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setAudienceMode('segment')}
                      className={cn(
                        'rounded-control border px-3 py-1.5 text-xs font-semibold',
                        audienceMode === 'segment' ? 'border-brand bg-brand-tint text-brand-deep' : 'border-line text-ink-2'
                      )}
                    >
                      Saved audience
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudienceMode('filter')}
                      className={cn(
                        'rounded-control border px-3 py-1.5 text-xs font-semibold',
                        audienceMode === 'filter' ? 'border-brand bg-brand-tint text-brand-deep' : 'border-line text-ink-2'
                      )}
                    >
                      Build new audience
                    </button>
                  </div>

                  {audienceMode === 'segment' ? (
                    <div>
                      <label htmlFor="wizard-segment" className="block text-xs font-medium text-ink-2">
                        Choose a saved audience
                      </label>
                      <select
                        id="wizard-segment"
                        value={segmentId}
                        onChange={(e) => setSegmentId(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                      >
                        <option value="">— Select —</option>
                        {segments.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name} ({filterSummary(s.filter_json)})
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="space-y-3 rounded-panel border border-line-2 p-3">
                      {tags.length > 0 && (
                        <div>
                          <div className="text-xs font-medium text-ink-2">Tags</div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {tags.map((t) => {
                              const active = (filter.tags ?? []).includes(t.name)
                              return (
                                <button
                                  key={t.id}
                                  type="button"
                                  onClick={() => toggleFilterTag(t.name)}
                                  className={cn(
                                    'rounded-full px-2.5 py-1 text-xs font-semibold',
                                    active ? 'bg-purple-600 text-white' : 'bg-line-2 text-ink-2 hover:bg-purple-50'
                                  )}
                                >
                                  {active ? `✓ ${t.name}` : `+ ${t.name}`}
                                </button>
                              )
                            })}
                          </div>
                        </div>
                      )}
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div>
                          <label className="block text-xs font-medium text-ink-2">Guest type</label>
                          <select
                            value={filter.guest_type ?? ''}
                            onChange={(e) => setFilterField('guest_type', e.target.value as GuestType | '')}
                            className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                          >
                            <option value="">Any</option>
                            {Object.entries(GUEST_TYPE_LABELS).map(([val, label]) => (
                              <option key={val} value={val}>
                                {label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-ink-2">Opt-in</label>
                          <select
                            value={filter.opt_in ?? ''}
                            onChange={(e) => setFilterField('opt_in', e.target.value as SegmentFilter['opt_in'])}
                            className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                          >
                            <option value="">Any</option>
                            <option value="whatsapp">WhatsApp opt-in</option>
                            <option value="email">Email opt-in</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-ink-2">Last stay before</label>
                          <input
                            type="date"
                            value={filter.last_stay_before ?? ''}
                            onChange={(e) => setFilterField('last_stay_before', e.target.value)}
                            className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-ink-2">Last stay after</label>
                          <input
                            type="date"
                            value={filter.last_stay_after ?? ''}
                            onChange={(e) => setFilterField('last_stay_after', e.target.value)}
                            className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-ink-2">Added after</label>
                          <input
                            type="date"
                            value={filter.created_after ?? ''}
                            onChange={(e) => setFilterField('created_after', e.target.value)}
                            className="mt-1 w-full rounded-control border border-line bg-white px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <label className="flex items-center gap-2 text-xs font-medium text-ink-2">
                        <input
                          type="checkbox"
                          checked={!!filter.stayed_before}
                          onChange={(e) => setFilterField('stayed_before', e.target.checked)}
                        />
                        Has stayed with us before
                      </label>
                      <div>
                        <label htmlFor="wizard-seg-name" className="block text-xs font-medium text-ink-2">
                          Save this audience as (optional name)
                        </label>
                        <input
                          id="wizard-seg-name"
                          value={saveSegmentName}
                          onChange={(e) => setSaveSegmentName(e.target.value)}
                          placeholder="e.g. Repeat guests — Onam"
                          className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  {/* Live audience preview */}
                  <div className="rounded-panel border border-line-2 bg-line-2/30 p-3 text-xs">
                    {previewLoading ? (
                      <span className="text-ink-2">Checking audience…</span>
                    ) : preview ? (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-x-4 gap-y-1 font-semibold text-ink">
                          <span className="inline-flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" /> {preview.count} matching
                          </span>
                          <span className="text-emerald-700">{preview.ready_count} ready on {channel}</span>
                          {preview.blocked_count > 0 && <span className="text-rose-600">{preview.blocked_count} blocked (no opt-in / unsubscribed)</span>}
                        </div>
                        {preview.sample && preview.sample.length > 0 && (
                          <div className="text-ink-2">
                            Sample: {preview.sample.slice(0, 6).map((g) => g.name).join(', ')}
                            {preview.ready_count > 6 ? '…' : ''}
                          </div>
                        )}
                      </div>
                    ) : (
                      <span className="text-ink-2">Select or build an audience to see matching guests.</span>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 2: CREATIVE */}
              {step === 2 && (
                <div className="space-y-3">
                  <p className="text-xs text-ink-2">
                    Pick a {channel === 'whatsapp' ? 'WhatsApp' : 'email'}-ready creative. Manage or upload new creatives in the{' '}
                    <Link href="/creatives" className="text-brand-deep underline">
                      Creative Library
                    </Link>
                    .
                  </p>
                  {compatibleCreatives.length === 0 ? (
                    <div className="rounded-panel border border-dashed border-line-2 p-6 text-center text-sm text-ink-2">
                      No creatives for {channel} yet. Upload one in the Creative Library first.
                    </div>
                  ) : (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {compatibleCreatives.map((c) => (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => setCreativeId(c.id)}
                          className={cn(
                            'flex items-start gap-3 rounded-panel border p-3 text-left',
                            creativeId === c.id ? 'border-brand bg-brand-tint/40' : 'border-line-2 hover:bg-line-2/30'
                          )}
                        >
                          {c.media_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={c.media_url} alt="" className="h-16 w-16 shrink-0 rounded-lg border border-line object-cover" />
                          ) : (
                            <div className="grid h-16 w-16 shrink-0 place-items-center rounded-lg bg-line-2 text-ink-3">
                              <ImageIcon className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0 flex-1 text-xs">
                            <div className="font-semibold text-ink">{c.title}</div>
                            <div className="text-ink-2">{c.season_tag || 'No season tag'} · {c.channel}</div>
                            {c.channel !== 'whatsapp' && c.subject_template ? (
                              <div className="mt-1 truncate text-ink-2">Subject: {c.subject_template}</div>
                            ) : null}
                            {c.wa_template_name ? (
                              <div className="mt-1 truncate text-ink-2">Template: {c.wa_template_name}</div>
                            ) : null}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* STEP 3: PREVIEW */}
              {step === 3 && (
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-3">
                    <div>
                      <label htmlFor="wizard-name" className="block text-xs font-medium text-ink-2">
                        Campaign name *
                      </label>
                      <input
                        id="wizard-name"
                        value={campaignName}
                        onChange={(e) => setCampaignName(e.target.value)}
                        placeholder="e.g. Onam long weekend"
                        className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label htmlFor="wizard-cap" className="block text-xs font-medium text-ink-2">
                        Daily cap (messages per day)
                      </label>
                      <input
                        id="wizard-cap"
                        type="number"
                        min={1}
                        max={500}
                        value={dailyCap}
                        onChange={(e) => setDailyCap(e.target.value)}
                        className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm"
                      />
                      <p className="mt-1 text-[11px] text-ink-2">
                        Tenants are also capped by the property daily cap in Settings (default 30/day across both channels).
                      </p>
                    </div>
                    <div className="rounded-panel border border-line-2 bg-line-2/30 p-3 text-xs space-y-1">
                      <div><b>Channel:</b> {channel}</div>
                      <div><b>Audience:</b> {filterSummary(activeFilter)}</div>
                      <div>
                        <b>Recipients:</b> {preview ? `${preview.ready_count} ready, ${preview.blocked_count} blocked` : '—'}
                      </div>
                      <div><b>Send window:</b> 9:00 AM – 8:00 PM IST (cron sends small batches every 15 min)</div>
                    </div>
                  </div>

                  {/* Message mock */}
                  <div className="space-y-2">
                    <div className="text-xs font-semibold uppercase tracking-wide text-ink-2">
                      {channel === 'whatsapp' ? 'WhatsApp preview' : 'Email preview'}
                    </div>
                    {selectedCreative ? (
                      <div className="overflow-hidden rounded-panel border border-line-2 bg-white">
                        {selectedCreative.media_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={selectedCreative.media_url} alt={selectedCreative.title} className="max-h-48 w-full object-cover" />
                        ) : null}
                        <div className="space-y-1.5 p-3 text-xs">
                          {channel === 'email' && selectedCreative.subject_template ? (
                            <div className="font-semibold text-ink">{selectedCreative.subject_template}</div>
                          ) : null}
                          <div className="whitespace-pre-wrap text-ink-2">
                            {selectedCreative.body_template || 'No body text on this creative.'}
                          </div>
                          {channel === 'whatsapp' ? (
                            <div className="pt-1 text-[11px] text-ink-3">
                              Template: {selectedCreative.wa_template_name || 'uses default from Settings'}
                            </div>
                          ) : (
                            <div className="pt-1 text-[11px] text-ink-3">Unsubscribe link is added automatically.</div>
                          )}
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-ink-3">No creative selected.</p>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 4: SCHEDULE / SEND */}
              {step === 4 && (
                <div className="space-y-4">
                  <div>
                    <label htmlFor="wizard-schedule" className="block text-xs font-medium text-ink-2">
                      Schedule for later (optional — leave blank to start now)
                    </label>
                    <input
                      id="wizard-schedule"
                      type="datetime-local"
                      value={scheduledAt}
                      onChange={(e) => setScheduledAt(e.target.value)}
                      className="mt-1 w-full max-w-xs rounded-control border border-line px-3 py-2 text-sm"
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-start gap-2 rounded-panel border border-line-2 p-3">
                      <input type="radio" checked={sendMode === 'send'} onChange={() => setSendMode('send')} className="mt-1" />
                      <span className="text-xs">
                        <span className="block font-semibold text-ink">
                          {scheduledAt ? 'Schedule' : 'Start sending'} through the controlled queue
                        </span>
                        <span className="text-ink-2">
                          Consent is re-checked at send time. Messages go out in batches up to the daily cap inside the IST window.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2 rounded-panel border border-line-2 p-3">
                      <input type="radio" checked={sendMode === 'draft'} onChange={() => setSendMode('draft')} className="mt-1" />
                      <span className="text-xs">
                        <span className="block font-semibold text-ink">Save as draft</span>
                        <span className="text-ink-2">Queue recipients now, send later from the campaign list.</span>
                      </span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3">
              <button
                type="button"
                onClick={() => (step === 1 ? setWizardOpen(false) : setStep((s) => s - 1))}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-line-2"
              >
                {step === 1 ? 'Cancel' : 'Back'}
              </button>
              {step < 4 ? (
                <button
                  type="button"
                  onClick={() => {
                    if (step === 1) void nextFromAudience()
                    else if (step === 2) {
                      if (!creativeId) {
                        toast.error('Pick a creative')
                        return
                      }
                      setStep(3)
                    } else {
                      if (!campaignName.trim()) {
                        toast.error('Give the campaign a name')
                        return
                      }
                      setStep(4)
                    }
                  }}
                  className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
                >
                  Continue <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void submitCampaign()}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {submitting ? 'Working…' : sendMode === 'draft' ? 'Save draft' : scheduledAt ? 'Schedule campaign' : 'Create & send'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── Report modal ─────────────────────────────────────────────── */}
      {report && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="flex max-h-[calc(100dvh-2rem)] w-full max-w-3xl flex-col rounded-xl bg-white shadow-xl">
            <div className="flex items-start justify-between border-b border-line px-5 py-4">
              <div>
                <h2 className="text-base font-bold text-ink">{report.campaign.name}</h2>
                <div className="mt-1 flex items-center gap-2 text-xs text-ink-2">
                  <ChannelBadge channel={report.campaign.channel} />
                  <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize', STATUS_STYLE[report.campaign.status])}>
                    {report.campaign.status}
                  </span>
                  <span>cap {report.campaign.daily_cap}/day</span>
                </div>
              </div>
              <button type="button" onClick={() => setReport(null)} className="rounded p-1 text-ink-3 hover:text-ink" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-4 text-sm">
              {/* Funnel strip */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                {report.funnel.map((stepItem, i) => (
                  <div key={stepItem.key} className="relative rounded-panel border border-line-2 bg-line-2/30 p-3">
                    <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-2">{stepItem.label}</div>
                    <div className="mt-1 text-2xl font-bold leading-none text-ink">{stepItem.count}</div>
                    {i < report.funnel.length - 1 ? (
                      <ArrowRight className="absolute -right-2.5 top-1/2 hidden h-4 w-4 -translate-y-1/2 text-ink-3 sm:block" />
                    ) : null}
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                <span>Total recipients: <b className="text-ink">{report.stats.total}</b></span>
                <span>Queued: <b className="text-ink">{report.stats.queued}</b></span>
                <span>Failed: <b className="text-ink">{report.stats.failed}</b></span>
                <span>Blocked (opt-out): <b className="text-ink">{report.stats.opted_out}</b></span>
              </div>

              {/* Recipients */}
              <div className="overflow-hidden rounded-panel border border-line-2">
                <div className="max-h-[320px] overflow-y-auto">
                  <table className="w-full min-w-[560px] text-xs">
                    <thead className="sticky top-0 bg-line-2/60 text-left text-[11px] uppercase tracking-wide text-ink-2">
                      <tr>
                        <th className="px-3 py-2">Guest</th>
                        <th className="px-3 py-2">Address</th>
                        <th className="px-3 py-2">Status</th>
                        <th className="px-3 py-2">Replied</th>
                        <th className="px-3 py-2">Follow-up</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line-2">
                      {report.recipients.map((r) => (
                        <tr key={r.id}>
                          <td className="px-3 py-2 font-medium text-ink">{r.guest_name || 'Guest'}</td>
                          <td className="px-3 py-2 text-ink-2">{r.channel_address}</td>
                          <td className="px-3 py-2">
                            <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize', RECIPIENT_STYLE[r.status] ?? 'bg-gray-100 text-gray-700')}>
                              {r.status.replace('_', ' ')}
                            </span>
                            {r.error_reason ? <div className="mt-0.5 text-[10px] text-rose-600">{r.error_reason}</div> : null}
                          </td>
                          <td className="px-3 py-2 text-ink-2">{r.replied_at ? new Date(r.replied_at).toLocaleString('en-IN') : '—'}</td>
                          <td className="px-3 py-2">
                            {r.followup_enquiry_id ? (
                              <Link href="/enquiries" className="text-brand-deep underline">
                                Enquiry created
                              </Link>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                      {report.recipients.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-3 py-6 text-center text-ink-3">
                            No recipients.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3">
              {(report.campaign.status === 'draft' || report.campaign.status === 'paused') && (
                <button
                  type="button"
                  onClick={async () => {
                    const id = report.campaign.id
                    setReport(null)
                    const row = campaigns.find((c) => c.id === id)
                    if (row) await sendCampaign(row)
                    else await load()
                  }}
                  className="inline-flex items-center gap-1.5 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
                >
                  <Send className="h-4 w-4" /> {report.campaign.status === 'paused' ? 'Resume' : 'Send now'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setReport(null)}
                className="rounded-control border border-line px-4 py-2 text-sm font-medium text-ink hover:bg-line-2"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
