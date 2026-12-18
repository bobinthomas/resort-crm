'use client'

import { tenantDateOf } from '@/lib/date-range'

type Props = {
  date: string
  time: string
  onDateChange: (date: string) => void
  onTimeChange: (time: string) => void
  /** Tailwind classes for both inputs, so each form keeps its own input style. */
  inputClassName: string
}

/**
 * "When did this enquiry come in" — a required IST date plus an optional time.
 * Turn the pair into the stored instant with enquiryDateInputToIso().
 */
export function EnquiryDateFields({ date, time, onDateChange, onTimeChange, inputClassName }: Props) {
  const today = tenantDateOf()

  return (
    <div>
      <div className="flex gap-2">
        <input
          type="date"
          aria-label="Enquiry date"
          value={date}
          max={today}
          required
          onChange={(e) => onDateChange(e.target.value)}
          className={`min-w-0 flex-1 ${inputClassName}`}
        />
        <input
          type="time"
          aria-label="Enquiry time (optional)"
          value={time}
          onChange={(e) => onTimeChange(e.target.value)}
          className={`w-32 shrink-0 ${inputClassName}`}
        />
      </div>
      {!time && date && date < today && (
        <p className="mt-1 text-[11px] text-gray-400">No time given, so it&apos;s saved as 12:00 PM that day.</p>
      )}
    </div>
  )
}
