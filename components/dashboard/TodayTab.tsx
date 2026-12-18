'use client'

import Link from 'next/link'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  CalendarCheck,
  CalendarClock,
  LogOut,
  MessageCircle,
  PhoneCall,
  Sparkles,
  Star,
  UserPlus,
  Users,
} from 'lucide-react'
import { cn, formatIndianPhone, getWhatsAppUrl, enquiryReceivedAt } from '@/lib/utils'
import { formatTenantDateTime, shortTimeAgo } from '@/lib/date-range'
import { greetingFor, type MyDayEnquiry, type MyDayPayload, type MyDayStay } from '@/lib/my-day'

/** "3h ago", "18 Sep", or "yesterday" / "just now" in lower case to sit mid-sentence. */
function lowerAgo(iso: string): string {
  const s = shortTimeAgo(iso)
  return s === 'Just now' || s === 'Yesterday' ? s.toLowerCase() : s
}

function shortDate(dateStr: string): string {
  return formatTenantDateTime(`${dateStr}T06:30:00.000Z`, { time: false, year: false })
}

const TONES = {
  blue: 'bg-blue-50 text-blue-600',
  violet: 'bg-violet-50 text-violet-600',
  amber: 'bg-amber-50 text-amber-600',
  green: 'bg-emerald-50 text-emerald-600',
  rose: 'bg-rose-50 text-rose-600',
  slate: 'bg-slate-100 text-slate-600',
}

function Tile({
  label,
  value,
  hint,
  href,
  icon: Icon,
  tone,
}: {
  label: string
  value: number
  hint?: string
  href: string
  icon: typeof Star
  tone: keyof typeof TONES
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col gap-3 rounded-panel border border-line-2 bg-white p-4 transition-colors hover:border-brand/40 hover:bg-brand-tint/30"
    >
      <div className="flex items-center justify-between">
        <span className={cn('grid h-8 w-8 place-items-center rounded-full', TONES[tone])}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
        <ArrowRight className="h-4 w-4 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
      </div>
      <div>
        <div className="text-3xl font-bold leading-none text-ink">
          {value}
        </div>
        <div className="mt-1.5 text-sm font-semibold text-ink">{label}</div>
        {hint ? <div className="mt-0.5 text-xs text-ink-2">{hint}</div> : null}
      </div>
    </Link>
  )
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h2 className="text-[11px] font-bold uppercase tracking-[1.2px] text-ink-2">{children}</h2>
}

function StayList({ title, dateLabel, stays, emptyText, showWhatsApp }: { title: string; dateLabel: string; stays: MyDayStay[]; emptyText: string; showWhatsApp: boolean }) {
  return (
    <section className="rounded-panel border border-line-2 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-ink">{title}</h3>
          <p className="mt-0.5 text-xs text-ink-2">{dateLabel}</p>
        </div>
        <Link href="/stays" className="text-xs font-semibold text-brand-deep hover:underline">
          All stays
        </Link>
      </div>
      {stays.length === 0 ? (
        <p className="mt-4 rounded-panel border border-dashed border-line-2 px-4 py-8 text-center text-sm text-ink-2">{emptyText}</p>
      ) : (
        <ul className="mt-4 divide-y divide-line-2 overflow-hidden rounded-panel border border-line-2">
          {stays.map((s) => (
            <li key={s.id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold text-ink">{s.guest_name || 'Unnamed guest'}</div>
                <div className="truncate text-xs text-ink-2">
                  {s.room_package || 'Room / package not set'}
                  {s.party_size ? ` · ${s.party_size} guest${s.party_size === 1 ? '' : 's'}` : ''}
                  {s.host_name ? ` · Host ${s.host_name}` : ''}
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">
                {s.check_in_date === s.check_out_date ? 'Day visit' : s.check_in_date > s.check_out_date ? '' : ''}
                {s.check_out_date ? shortDate(s.check_out_date) : ''}
              </span>
              {showWhatsApp && s.phone ? (
                <a
                  href={getWhatsAppUrl(s.phone, `Hi ${s.guest_name.split(' ')[0] || ''}, `)}
                  target="_blank"
                  rel="noreferrer"
                  className="shrink-0 rounded-control border border-line p-1.5 text-emerald-600 hover:bg-emerald-50"
                  aria-label={`WhatsApp ${s.guest_name}`}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type EnquiryGroup = {
  key: string
  title: string
  note: string
  total: number
  enquiries: MyDayEnquiry[]
  when: (l: MyDayEnquiry) => string
  dot: string
}

function EnquiriesToWork({ groups }: { groups: EnquiryGroup[] }) {
  return (
    <section className="rounded-panel border border-line-2 bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-ink">Enquiries to work</h3>
        <Link href="/enquiries" className="text-xs font-semibold text-brand-deep hover:underline">
          Open enquiries
        </Link>
      </div>
      <div className="mt-3 grid gap-4 lg:grid-cols-3">
        {groups.map((g) => (
          <div key={g.key}>
            <div className="flex items-baseline justify-between gap-2 border-b border-line-2 pb-2">
              <div className="flex items-center gap-2">
                <span className={cn('h-2 w-2 rounded-full', g.dot)} aria-hidden />
                <span className="text-sm font-semibold text-ink">{g.title}</span>
                <span className="rounded-full bg-line-2 px-1.5 text-[11px] font-bold text-ink-2">{g.total}</span>
              </div>
              <span className="text-[11px] text-ink-3">{g.note}</span>
            </div>
            {g.enquiries.length === 0 ? (
              <p className="py-4 text-center text-xs text-ink-3">Nothing here.</p>
            ) : (
              <ul className="divide-y divide-line-2">
                {g.enquiries.map((l) => (
                  <li key={l.id} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold text-ink">{l.guest_name}</div>
                      <div className="truncate text-xs text-ink-2">
                        {l.phone ? formatIndianPhone(l.phone) : 'No number'} · {g.when(l)}
                        {l.room_or_package_interest ? ` · ${l.room_or_package_interest}` : ''}
                      </div>
                    </div>
                    {l.phone ? (
                      <a
                        href={`tel:${l.phone}`}
                        className="shrink-0 rounded-control border border-line px-2.5 py-1 text-xs font-semibold text-ink hover:bg-line-2"
                      >
                        Call
                      </a>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
            {g.total > g.enquiries.length ? (
              <Link href="/enquiries" className="mt-1 block text-xs font-semibold text-brand-deep hover:underline">
                +{g.total - g.enquiries.length} more
              </Link>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  )
}

export function TodayTab() {
  const { data, isLoading, error } = useQuery<MyDayPayload>({
    queryKey: ['my-day'],
    refetchInterval: 60_000,
    queryFn: async () => {
      const res = await fetch('/api/my-day')
      if (!res.ok) throw new Error('Could not load today')
      return res.json()
    },
  })

  if (isLoading) {
    return <div className="h-[320px] animate-pulse rounded-panel border border-line-2 bg-line-2" />
  }
  if (error || !data) {
    return <div className="rounded-panel border border-rose-200 bg-rose-50 p-8 text-center text-sm text-rose-700">Could not load today. Refresh to try again.</div>
  }

  const { today, tomorrow, work } = data
  const todayLabel = shortDate(today.date)

  return (
    <div className="space-y-5">
      <p className="text-sm text-ink-2">
        <span className="font-semibold text-ink">
          {greetingFor(new Date(data.now))}
          {data.firstName ? `, ${data.firstName}` : ''}.
        </span>{' '}
        {formatTenantDateTime(data.now, { year: false, time: false })}
        {today.arrivals.length > 0
          ? ` · ${today.arrivals.length} arrival${today.arrivals.length === 1 ? '' : 's'} today`
          : ' · No arrivals today'}
      </p>

      {/* ── Stays ─────────────────────────────── */}
      <div className="space-y-3">
        <SectionTitle>Stays</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Arrivals today" value={today.arrivals.length} hint={todayLabel} href="/stays" icon={CalendarCheck} tone="blue" />
          <Tile label="In house" value={today.inHouse.length} hint="Checked in, still staying" href="/stays" icon={Users} tone="green" />
          <Tile label="Departures today" value={today.departures.length} hint={todayLabel} href="/stays" icon={LogOut} tone="amber" />
          <Tile label="Arrivals tomorrow" value={tomorrow.arrivals.length} hint="Next day" href="/stays" icon={CalendarClock} tone="violet" />
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <StayList title="Arrivals today" dateLabel={todayLabel} stays={today.arrivals} emptyText="No arrivals today." showWhatsApp />
          <StayList title="Arrivals tomorrow" dateLabel={shortDate(tomorrow.date)} stays={tomorrow.arrivals} emptyText="No arrivals booked for tomorrow yet." showWhatsApp />
        </div>
      </div>

      {/* ── Enquiries ─────────────────────────────────── */}
      <div className="space-y-3">
        <SectionTitle>Enquiries</SectionTitle>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Follow-ups due" value={work.followUpsDue} hint="Contacted, call back now" href="/enquiries" icon={PhoneCall} tone="amber" />
          <Tile label="New enquiries" value={work.newEnquiries} hint="Not contacted yet" href="/enquiries" icon={UserPlus} tone="slate" />
          <Tile label="Interested" value={work.interested} hint="Ready to convert" href="/enquiries" icon={CalendarCheck} tone="blue" />
          <Tile label="Campaign replies" value={work.campaignReplies} hint="Needs a human reply" href="/enquiries" icon={MessageCircle} tone="rose" />
        </div>
        <EnquiriesToWork
          groups={[
            {
              key: 'followups',
              title: 'Follow-up due',
              note: 'oldest first',
              total: work.followUpsDue,
              enquiries: work.followUps,
              dot: 'bg-amber-500',
              when: (l) => (l.follow_up_due_at ? `due ${lowerAgo(l.follow_up_due_at)}` : 'no contact in 24h'),
            },
            {
              key: 'campaign',
              title: 'Campaign replies',
              note: 'newest first',
              total: work.campaignReplies,
              enquiries: work.campaignReplyList,
              dot: 'bg-rose-500',
              when: (l) => `replied ${lowerAgo(enquiryReceivedAt(l))}`,
            },
            {
              key: 'interested',
              title: 'Interested',
              note: 'newest first',
              total: work.interested,
              enquiries: work.interestedList,
              dot: 'bg-blue-500',
              when: (l) => `came in ${lowerAgo(enquiryReceivedAt(l))}`,
            },
          ]}
        />
      </div>

      {/* ── Reviews ───────────────────────────────── */}
      {work.reviewsEnabled ? (
        <div className="space-y-3">
          <SectionTitle>Google reviews</SectionTitle>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <Tile label="Review nudges" value={work.reviewNudgesDue} hint="Due a reminder" href="/reviews" icon={Star} tone="rose" />
            <Tile label="Ready to ask" value={work.readyToAsk} hint="Recent check-outs, not asked" href="/reviews" icon={Sparkles} tone="green" />
          </div>
        </div>
      ) : null}
    </div>
  )
}
