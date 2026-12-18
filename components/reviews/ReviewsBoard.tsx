'use client'

import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { Check, MoreHorizontal, Plus, Send, Star } from 'lucide-react'
import { displayName, parseDbDate } from '@/lib/utils'
import { formatTenantDateTime, shortTimeAgo } from '@/lib/date-range'
import {
  canCancelAsk,
  canUndoNudge,
  shortReviewDate,
  type ReviewClientSettings,
  type ReviewRequestView,
} from '@/lib/review-requests'
import { REVIEWS_CHANGED_EVENT, markReviewed, runReviewAction } from '@/lib/review-client'
import { GuestDetailDrawer } from '@/components/guests/GuestDetailDrawer'
import { AskReviewDialog, type AskGuest } from './AskReviewDialog'
import type { Guest } from '@/types'

export type ReviewRow = {
  request: ReviewRequestView
  guest: Guest
  treatment: string | null
  outcomeAt: number | null
}
export type ReadyRow = { stayId: string; scheduledAt: string; treatment: string | null; guest: Guest }

type Dialog =
  | { kind: 'ask'; guest?: AskGuest; stayId?: string }
  | { kind: 'nudge'; guest: AskGuest; request: ReviewRequestView }

const DONE_PAGE_SIZE = 20
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function monthLabel(m: string) {
  const [y, mo] = m.split('-').map(Number)
  return `${MONTHS[mo - 1]} ${y}`
}

function lastMonths(thisMonth: string, count: number): string[] {
  const [y, m] = thisMonth.split('-').map(Number)
  const out: string[] = []
  for (let i = 0; i < count; i++) {
    const d = new Date(Date.UTC(y, m - 1 - i, 1))
    out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

function opened(r: ReviewRequestView) {
  return r.first_opened_at ? (
    <span className="text-emerald-700">Opened link {shortReviewDate(r.first_opened_at)}</span>
  ) : (
    <span>Not opened</span>
  )
}

function toAsk(p: Guest): AskGuest {
  return { id: p.id, name: p.name, phone: p.phone }
}

function Section({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  return (
    <section className="rounded-xl border border-line bg-white shadow-sm">
      <h2 className="flex items-center gap-2 border-b border-line-2 px-4 py-3 text-sm font-semibold text-ink">
        {title}
        <span className="rounded-full bg-line-2 px-2 py-0.5 text-[11px] font-semibold text-ink-2">{count}</span>
      </h2>
      <ul className="divide-y divide-line-2">{children}</ul>
    </section>
  )
}

function IconButton({ label, onClick, children, tone = 'default' }: { label: string; onClick: () => void; children: ReactNode; tone?: 'default' | 'good' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={
        tone === 'good'
          ? 'rounded-control border border-emerald-200 p-1.5 text-emerald-700 hover:bg-emerald-50'
          : 'rounded-control border border-line p-1.5 text-ink-2 hover:bg-line-2'
      }
    >
      {children}
    </button>
  )
}

function TextButton({ onClick, children, primary }: { onClick: () => void; children: ReactNode; primary?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        primary
          ? 'inline-flex items-center gap-1 rounded-control bg-brand px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-brand-deep'
          : 'rounded-control border border-line px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-line-2'
      }
    >
      {children}
    </button>
  )
}

export function ReviewsBoard({
  header,
  settings,
  month,
  thisMonth,
  stats,
  rows,
  ready,
}: {
  header: ReactNode
  settings: ReviewClientSettings
  month: string
  thisMonth: string
  stats: { asked: number; opened: number; reviewed: number }
  rows: ReviewRow[]
  ready: ReadyRow[]
}) {
  const router = useRouter()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const [drawerGuest, setDrawerGuest] = useState<Guest | null>(null)
  const [donePage, setDonePage] = useState(1)

  // Any change (here, in a dialog or a toast's Undo) re-reads the page.
  useEffect(() => {
    const onChange = () => router.refresh()
    window.addEventListener(REVIEWS_CHANGED_EVENT, onChange)
    return () => window.removeEventListener(REVIEWS_CHANGED_EVENT, onChange)
  }, [router])

  const due = rows.filter((r) => r.request.state === 'nudge_due')
  const waiting = rows.filter((r) => r.request.state === 'waiting' || r.request.state === 'nudged')
  const done = useMemo(
    () =>
      rows
        .filter((r) => r.request.state === 'reviewed' || r.request.state === 'no_review')
        .sort((a, b) => (b.outcomeAt ?? 0) - (a.outcomeAt ?? 0)),
    [rows]
  )
  const donePages = Math.max(1, Math.ceil(done.length / DONE_PAGE_SIZE))
  const donePaged = done.slice((donePage - 1) * DONE_PAGE_SIZE, donePage * DONE_PAGE_SIZE)

  const rate = stats.asked > 0 ? Math.round((stats.reviewed / stats.asked) * 100) : null
  const clinicName = settings.tenantName

  const name = (p: Guest) => (
    <button type="button" onClick={() => setDrawerGuest(p)} className="truncate text-left text-sm font-semibold text-ink hover:text-brand hover:underline">
      {displayName(p.name)}
    </button>
  )

  return (
    <>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {header}
        <button
          type="button"
          onClick={() => setDialog({ kind: 'ask' })}
          className="inline-flex items-center justify-center gap-1.5 rounded-control bg-brand px-3 py-2 text-sm font-semibold text-white hover:bg-brand-deep"
        >
          <Plus className="h-4 w-4" />
          Ask for a review
        </button>
      </div>

      {/* Month numbers */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-xs font-medium text-ink-2">Requests asked in</p>
          <select
            value={month}
            onChange={(e) => router.push(e.target.value === thisMonth ? '/reviews' : `/reviews?month=${e.target.value}`)}
            aria-label="Month"
            className="rounded-control border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {lastMonths(thisMonth, 12).map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {[
            { label: 'Asked', value: String(stats.asked) },
            { label: 'Opened link', value: String(stats.opened) },
            { label: 'Reviewed', value: String(stats.reviewed) },
            { label: 'Review rate', value: rate === null ? '–' : `${rate}%` },
          ].map((s) => (
            <div key={s.label} className="rounded-xl border border-line bg-white px-4 py-3 shadow-sm">
              <p className="text-xs text-ink-2">{s.label}</p>
              <p className="mt-1 text-2xl font-semibold tabular-nums text-ink">{s.value}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Due for a nudge (hidden when empty) */}
      {due.length > 0 ? (
        <Section title="Due for a nudge" count={due.length}>
          {due.map(({ request: r, guest, treatment }) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                {name(guest)}
                <p className="text-xs text-ink-2">
                  Asked {shortReviewDate(r.asked_at)}
                  {treatment ? ` · ${treatment}` : ''} · {opened(r)}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <TextButton primary onClick={() => setDialog({ kind: 'nudge', guest: toAsk(guest), request: r })}>
                  <Send className="h-3.5 w-3.5" />
                  Send nudge
                </TextButton>
                <IconButton label="Mark reviewed" tone="good" onClick={() => void markReviewed(r.id)}>
                  <Check className="h-3.5 w-3.5" />
                </IconButton>
                <TextButton onClick={() => void runReviewAction(r.id, 'skip', 'Closed with no review')}>Skip</TextButton>
              </div>
            </li>
          ))}
        </Section>
      ) : null}

      {/* Ready to ask */}
      <Section title="Ready to ask" count={ready.length}>
        {ready.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-ink-3">Stays checked out in the last 7 days show up here.</li>
        ) : (
          ready.map((a) => (
            <li key={a.stayId} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                {name(a.guest)}
                <p className="text-xs text-ink-2">
                  {a.treatment ? `${a.treatment} · ` : ''}
                  Checked out {formatTenantDateTime(parseDbDate(a.scheduledAt), { year: false, time: false })} ({shortTimeAgo(parseDbDate(a.scheduledAt))})
                </p>
              </div>
              <TextButton primary onClick={() => setDialog({ kind: 'ask', guest: toAsk(a.guest), stayId: a.stayId })}>
                <Star className="h-3.5 w-3.5" />
                Ask
              </TextButton>
            </li>
          ))
        )}
      </Section>

      {/* Waiting */}
      <Section title="Waiting" count={waiting.length}>
        {waiting.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-ink-3">No open requests.</li>
        ) : (
          waiting.map(({ request: r, guest, treatment }) => {
            const undo = canCancelAsk(r)
            const undoNudge = r.state === 'nudged' && canUndoNudge(r)
            return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  {name(guest)}
                  <p className="text-xs text-ink-2">
                    Asked {shortReviewDate(r.asked_at)}
                    {r.nudged_at ? ` · Nudged ${shortReviewDate(r.nudged_at)}` : ''}
                    {treatment ? ` · ${treatment}` : ''} · {opened(r)}
                  </p>
                </div>
                <IconButton label="Mark reviewed" tone="good" onClick={() => void markReviewed(r.id)}>
                  <Check className="h-3.5 w-3.5" />
                </IconButton>
                {undo || undoNudge ? (
                  <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <button type="button" className="rounded-control border border-line p-1.5 text-ink-2 hover:bg-line-2" aria-label="More">
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content align="end" sideOffset={4} className="z-50 min-w-[160px] rounded-control border border-line bg-white p-1 shadow-lg">
                        {undo ? (
                          <DropdownMenu.Item
                            onSelect={() => void runReviewAction(r.id, 'cancel', 'Request cancelled')}
                            className="cursor-pointer rounded-[6px] px-3 py-1.5 text-sm text-ink outline-none hover:bg-line-2 focus:bg-line-2"
                          >
                            Undo ask (not sent)
                          </DropdownMenu.Item>
                        ) : null}
                        {undoNudge ? (
                          <DropdownMenu.Item
                            onSelect={() => void runReviewAction(r.id, 'undo_nudge', 'Nudge undone')}
                            className="cursor-pointer rounded-[6px] px-3 py-1.5 text-sm text-ink outline-none hover:bg-line-2 focus:bg-line-2"
                          >
                            Undo nudge (not sent)
                          </DropdownMenu.Item>
                        ) : null}
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root>
                ) : null}
              </li>
            )
          })
        )}
      </Section>

      {/* Done */}
      <Section title="Done in the last 30 days" count={done.length}>
        {done.length === 0 ? (
          <li className="px-4 py-6 text-center text-sm text-ink-3">Reviewed and closed requests show up here.</li>
        ) : (
          donePaged.map(({ request: r, guest, outcomeAt }) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                {name(guest)}
                <p className="text-xs text-ink-2">
                  {r.state === 'reviewed' ? (
                    <span className="font-medium text-emerald-700">Reviewed {shortReviewDate(outcomeAt)}</span>
                  ) : (
                    <span>No review · closed {shortReviewDate(outcomeAt)}</span>
                  )}
                  {' · '}asked {shortReviewDate(r.asked_at)}
                </p>
              </div>
              {r.state === 'reviewed' ? (
                <TextButton onClick={() => void runReviewAction(r.id, 'unmark_reviewed', 'Review unmarked')}>Unmark reviewed</TextButton>
              ) : (
                <div className="flex items-center gap-1.5">
                  <TextButton onClick={() => void markReviewed(r.id)}>Mark reviewed</TextButton>
                  <TextButton onClick={() => setDialog({ kind: 'ask', guest: toAsk(guest) })}>Ask again</TextButton>
                </div>
              )}
            </li>
          ))
        )}
        {donePages > 1 ? (
          <li className="flex items-center justify-end gap-2 px-4 py-2 text-xs text-ink-2">
            <button type="button" disabled={donePage <= 1} onClick={() => setDonePage((p) => p - 1)} className="rounded-control border border-line px-2 py-1 disabled:opacity-40">
              Previous
            </button>
            Page {donePage} of {donePages}
            <button type="button" disabled={donePage >= donePages} onClick={() => setDonePage((p) => p + 1)} className="rounded-control border border-line px-2 py-1 disabled:opacity-40">
              Next
            </button>
          </li>
        ) : null}
      </Section>

      {dialog?.kind === 'ask' ? (
        <AskReviewDialog guest={dialog.guest ?? null} stayId={dialog.stayId ?? null} onClose={() => setDialog(null)} />
      ) : null}
      {dialog?.kind === 'nudge' ? (
        <AskReviewDialog guest={dialog.guest} nudgeRequest={dialog.request} onClose={() => setDialog(null)} />
      ) : null}
      {drawerGuest ? (
        <GuestDetailDrawer guest={drawerGuest} onClose={() => setDrawerGuest(null)} onUpdated={() => router.refresh()} />
      ) : null}
    </>
  )
}
