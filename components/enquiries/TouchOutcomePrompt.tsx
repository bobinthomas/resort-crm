'use client'

import { useEffect, useRef, useState } from 'react'
import { addDays } from 'date-fns'
import { toast } from 'sonner'
import { cn, titleCaseName } from '@/lib/utils'
import { TENANT_UTC_OFFSET, tenantDateOf, tenantTimeOf } from '@/lib/date-range'
import { OUTCOME_LABELS, type TouchOutcome } from '@/lib/enquiry-next-step'
import { CHANNEL_LABELS, saveTouchOutcome, type TouchChannel } from '@/lib/enquiry-actions'
import type { Enquiry } from '@/types'

type FollowUpChoice = 'tomorrow' | 'in_3_days' | 'next_week' | 'pick'

const FOLLOW_UP_CHOICES: { key: FollowUpChoice; label: string }[] = [
  { key: 'tomorrow', label: 'Tomorrow' },
  { key: 'in_3_days', label: 'In 3 days' },
  { key: 'next_week', label: 'Next week' },
  { key: 'pick', label: 'Pick date' },
]

const OUTCOME_ORDER: TouchOutcome[] = ['no_reply', 'interested', 'booked', 'not_interested']

/** Same "from now" shortcuts as the enquiry drawer's follow-up scheduler. */
function followUpIso(choice: FollowUpChoice, pickedDate: string): string | null {
  const now = new Date()
  if (choice === 'tomorrow') return addDays(now, 1).toISOString()
  if (choice === 'in_3_days') return addDays(now, 3).toISOString()
  if (choice === 'next_week') return addDays(now, 7).toISOString()
  if (!pickedDate) return null
  // A picked day keeps the current time of day, like the shortcuts do.
  return new Date(`${pickedDate}T${tenantTimeOf(now)}:00.000${TENANT_UTC_OFFSET}`).toISOString()
}

/**
 * Shown after WhatsApp, Call or "Log a touch manually" on a Enquiries row. The touch is already logged by
 * then, so Skip keeps it with the default follow-up; Save records how it went
 * and replaces the follow-up date.
 */
export function TouchOutcomePrompt({
  enquiry,
  channel,
  touchCount,
  onDone,
}: {
  enquiry: Enquiry
  channel: TouchChannel
  touchCount: number
  onDone: () => void
}) {
  const [outcome, setOutcome] = useState<TouchOutcome | null>(null)
  const [choice, setChoice] = useState<FollowUpChoice>('tomorrow')
  const [pickedDate, setPickedDate] = useState('')
  const [saving, setSaving] = useState(false)
  const firstOptionRef = useRef<HTMLButtonElement>(null)

  const firstName = titleCaseName(enquiry.guest_name).split(' ')[0] || 'them'
  const needsFollowUp = outcome !== 'not_interested'

  useEffect(() => {
    firstOptionRef.current?.focus()
  }, [])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape' && !saving) onDone()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onDone, saving])

  async function save() {
    if (!outcome) return
    const due = needsFollowUp ? followUpIso(choice, pickedDate) : null
    if (needsFollowUp && !due) {
      toast.error('Pick a follow-up date')
      return
    }
    setSaving(true)
    const result = await saveTouchOutcome(enquiry, outcome, due)
    setSaving(false)
    if (!result.ok) {
      toast.error(result.error)
      return
    }
    toast.success('Saved')
    onDone()
  }

  return (
    <div className="fixed inset-0 z-[55] flex items-center justify-center bg-[rgba(16,24,40,0.35)] p-4">
      <div
        role="dialog"
        aria-modal
        aria-labelledby="touch-outcome-title"
        className="flex w-full max-w-[520px] flex-col gap-[18px] rounded-[14px] border border-[#E4E7EC] bg-white px-5 py-5 shadow-[0_8px_24px_rgba(16,24,40,0.08)] sm:px-6 sm:py-[22px]"
      >
        <div className="flex flex-col gap-1">
          <h2 id="touch-outcome-title" className="text-[17px] font-semibold text-[#16191F]">
            How did it go with {firstName}?
          </h2>
          <p className="text-[13px] text-[#5A6270]">
            {channel === 'manual' ? 'Touch' : `${CHANNEL_LABELS[channel]} touch`} logged just now · Touch {touchCount}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Outcome">
          {OUTCOME_ORDER.map((key, i) => (
            <button
              key={key}
              ref={i === 0 ? firstOptionRef : undefined}
              type="button"
              role="radio"
              aria-checked={outcome === key}
              onClick={() => setOutcome(key)}
              className={cn(
                'h-11 rounded-[10px] border px-2 text-sm',
                outcome === key
                  ? 'border-[#0B66C3] bg-[#E8F1FB] font-medium text-[#0B5CAD]'
                  : 'border-[#E4E7EC] bg-white text-[#16191F] hover:bg-[#FAFBFC]'
              )}
            >
              {OUTCOME_LABELS[key]}
            </button>
          ))}
        </div>

        {needsFollowUp && (
          <div className="flex flex-col gap-2">
            <span className="text-[13px] font-medium text-[#3D4450]">Next follow-up</span>
            <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Next follow-up">
              {FOLLOW_UP_CHOICES.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  role="radio"
                  aria-checked={choice === c.key}
                  onClick={() => setChoice(c.key)}
                  className={cn(
                    'h-10 whitespace-nowrap rounded-full px-3.5 text-[13px]',
                    choice === c.key
                      ? 'bg-[#16191F] text-white'
                      : 'border border-[#E4E7EC] bg-white text-[#16191F] hover:bg-[#FAFBFC]'
                  )}
                >
                  {c.label}
                </button>
              ))}
            </div>
            {choice === 'pick' && (
              <input
                type="date"
                aria-label="Follow-up date"
                value={pickedDate}
                min={tenantDateOf()}
                onChange={(e) => setPickedDate(e.target.value)}
                className="h-10 w-48 rounded-[10px] border border-[#E4E7EC] px-3 text-sm text-[#16191F] focus:outline-none focus:ring-2 focus:ring-[#0B66C3]"
              />
            )}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onDone}
            disabled={saving}
            className="h-11 px-4 text-sm text-[#3D4450] hover:text-[#16191F] disabled:opacity-50"
          >
            Skip
          </button>
          <button
            type="button"
            onClick={() => void save()}
            disabled={!outcome || saving}
            className="h-11 rounded-[10px] bg-[#0B66C3] px-5 text-sm font-semibold text-white hover:bg-[#084F97] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}
