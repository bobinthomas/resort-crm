'use client'

import { cn, formatIndianPhone, getWhatsAppUrl, hasPhone, enquiryReceivedAt, parseDbDate, titleCaseName } from '@/lib/utils'
import { tenantDateOf, formatTenantDateTime, shortTimeAgo } from '@/lib/date-range'
import { nextStep, type StepTone, type TouchOutcome } from '@/lib/enquiry-next-step'
import type { TouchChannel } from '@/lib/enquiry-actions'
import { EnquiryRowMenu, type EnquiryRowActions } from './EnquiryRowMenu'
import type { Enquiry } from '@/types'

/** Desktop column widths, shared with the list's header row. */
export const LEAD_GRID_COLUMNS = 'xl:grid-cols-[2.1fr_1.5fr_1fr_1.6fr_0.8fr_180px]'

const TONE_PILL: Record<StepTone, string> = {
  red: 'bg-[#FDECEC] text-[#B42318]',
  amber: 'bg-[#FFF1D6] text-[#8A5300]',
  blue: 'bg-[#E8F1FB] text-[#0B5CAD]',
  green: 'bg-[#E6F4EC] text-[#1A7443]',
  neutral: 'bg-[#F1F3F6] text-[#3D4450]',
}

export type EnquiryRowProps = {
  enquiry: Enquiry
  lastOutcome?: TouchOutcome
  now: number
  clinicName: string
  /** Set while this enquiry's touch is being logged, to stop double taps. */
  busy?: boolean
  onOpen: (enquiry: Enquiry) => void
  onContact: (enquiry: Enquiry, channel: TouchChannel) => void
  actions: EnquiryRowActions
}

/**
 * Clicks on the row itself open the enquiry; clicks on its links, buttons and
 * menus (including menu items rendered in a portal, whose events still bubble
 * through React) do their own thing.
 */
function openUnlessInteractive(e: React.MouseEvent<HTMLElement>, open: () => void) {
  const target = e.target as HTMLElement
  if (!e.currentTarget.contains(target)) return
  if (target.closest('a, button, input, select, textarea, [role="menuitem"], [role="menu"]')) return
  open()
}

function WhatsAppButton({ enquiry, clinicName, busy, onContact, className }: Pick<EnquiryRowProps, 'enquiry' | 'clinicName' | 'busy' | 'onContact'> & { className?: string }) {
  const message = `Hi ${titleCaseName(enquiry.guest_name)}, this is from ${clinicName}. How can we help you?`
  if (!hasPhone(enquiry.phone)) {
    return (
      <span
        title="No phone number — use Edit enquiry to add one"
        className={cn(
          'flex h-10 items-center justify-center rounded-[10px] border border-dashed border-[#E4E7EC] px-3 text-sm text-[#8A93A1]',
          className
        )}
      >
        No number
      </span>
    )
  }
  return (
    <a
      href={getWhatsAppUrl(enquiry.phone, message)}
      target="_blank"
      rel="noopener noreferrer"
      aria-disabled={busy || undefined}
      onClick={(e) => {
        if (busy) {
          e.preventDefault()
          return
        }
        onContact(enquiry, 'whatsapp')
      }}
      className={cn(
        'flex h-10 items-center justify-center gap-1.5 rounded-[10px] border border-[#CFE8D9] bg-white px-3 text-sm font-medium text-[#1A7443] hover:bg-[#F3FAF6]',
        busy && 'pointer-events-none opacity-60',
        className
      )}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M21 11.5a8.4 8.4 0 0 1-12.3 7.4L3 21l2.1-5.5A8.4 8.4 0 1 1 21 11.5z" />
      </svg>
      WhatsApp
    </a>
  )
}

export function EnquiryRow({ enquiry, lastOutcome, now, clinicName, busy, onOpen, onContact, actions }: EnquiryRowProps) {
  const name = titleCaseName(enquiry.guest_name) || 'Unnamed enquiry'
  const phone = formatIndianPhone(enquiry.phone)
  const interest = enquiry.room_or_package_interest || 'Not specified'
  const step = nextStep(enquiry, lastOutcome, now)

  const received = parseDbDate(enquiryReceivedAt(enquiry))
  const added = parseDbDate(enquiry.created_at)
  const backdated = tenantDateOf(received) !== tenantDateOf(added)
  const receivedLabel = shortTimeAgo(received, now)
  const receivedTitle =
    `Came in ${formatTenantDateTime(received)}` + (backdated ? ` · added ${formatTenantDateTime(added)}` : '')
  const addedLabel = `added ${formatTenantDateTime(added, { time: false, year: false })}`

  const nameButton = (
    <button
      type="button"
      onClick={() => onOpen(enquiry)}
      className="truncate text-left text-[15px] font-medium text-[#16191F] hover:text-[#0B66C3]"
      title={enquiry.guest_name}
    >
      {name}
    </button>
  )
  const phoneLink = !hasPhone(enquiry.phone) ? (
    <span className="w-fit text-xs italic text-[#8A93A1]">No phone number</span>
  ) : (
    <a
      href={`tel:${enquiry.phone}`}
      onClick={() => onContact(enquiry, 'call')}
      className="w-fit font-mono text-xs text-[#5A6270] hover:text-[#0B66C3]"
    >
      {phone}
    </a>
  )
  const stepPill = (
    <span className={cn('whitespace-nowrap rounded-full px-2.5 py-[3px] text-[13px] font-medium', TONE_PILL[step.tone])}>
      {step.label}
    </span>
  )

  return (
    <div
      id={`enquiry-${enquiry.id}`}
      onClick={(e) => openUnlessInteractive(e, () => onOpen(enquiry))}
      className={cn(
        'cursor-pointer border-b border-[#EEF0F3] transition-colors hover:bg-[#F7FAFE]',
        'xl:grid xl:h-16 xl:items-center xl:gap-4 xl:px-5',
        LEAD_GRID_COLUMNS
      )}
    >
      {/* Desktop cells */}
      <div className="hidden min-w-0 flex-col gap-0.5 xl:flex">
        {nameButton}
        {phoneLink}
      </div>
      <span
        className="hidden max-w-full justify-self-start truncate rounded-full bg-[#F1F3F6] px-2.5 py-1 text-[13px] text-[#3D4450] xl:block"
        title={interest}
      >
        {interest}
      </span>
      <span className="hidden truncate text-sm text-[#3D4450] xl:block" title={enquiry.source}>
        {enquiry.source}
      </span>
      <div className="hidden min-w-0 flex-col items-start gap-0.5 xl:flex">
        {stepPill}
        <span className="w-full truncate text-xs text-[#5A6270]" title={step.detail}>
          {step.detail}
        </span>
      </div>
      <div className="hidden min-w-0 text-sm text-[#5A6270] xl:block" title={receivedTitle}>
        <p className="truncate">{receivedLabel}</p>
        {backdated && <p className="truncate text-xs text-[#8A93A1]">{addedLabel}</p>}
      </div>
      <div className="hidden justify-end gap-2 xl:flex">
        <WhatsAppButton enquiry={enquiry} clinicName={clinicName} busy={busy} onContact={onContact} />
        <EnquiryRowMenu enquiry={enquiry} actions={actions} />
      </div>

      {/* Phone / tablet card */}
      <div className="flex flex-col gap-2 px-4 py-3 xl:hidden">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {nameButton}
            {phoneLink}
          </div>
          {stepPill}
        </div>
        <div className="flex min-w-0 items-center gap-2 text-[13px] text-[#5A6270]">
          <span className="min-w-0 truncate rounded-full bg-[#F1F3F6] px-2.5 py-0.5 text-[#3D4450]" title={interest}>
            {interest}
          </span>
          <span className="shrink-0">{enquiry.source}</span>
          <span aria-hidden className="shrink-0">·</span>
          <span className="shrink-0 whitespace-nowrap" title={receivedTitle}>
            {receivedLabel}
            {backdated ? ` (${addedLabel})` : ''}
          </span>
        </div>
        {step.detail && (
          <p className="truncate text-xs text-[#5A6270]" title={step.detail}>
            {step.detail}
          </p>
        )}
        <div className="flex gap-2 sm:justify-end">
          <WhatsAppButton enquiry={enquiry} clinicName={clinicName} busy={busy} onContact={onContact} className="flex-1 sm:flex-none" />
          <EnquiryRowMenu enquiry={enquiry} actions={actions} />
        </div>
      </div>
    </div>
  )
}
