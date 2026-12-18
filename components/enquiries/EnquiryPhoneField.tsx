'use client'

import { cn } from '@/lib/utils'

/**
 * Phone input with a "No number given" option — some enquiries (walk-ins,
 * word of mouth) come in without one. Validation lives in validateLeadPhone.
 */
export function EnquiryPhoneField({
  value,
  noNumber,
  onChange,
  onNoNumberChange,
  error,
  inputClassName,
  compact,
}: {
  value: string
  noNumber: boolean
  onChange: (value: string) => void
  onNoNumberChange: (noNumber: boolean) => void
  error?: string | null
  inputClassName?: string
  /** One row: the input with a small "No number" checkbox beside it, instead of the toggle above it. */
  compact?: boolean
}) {
  if (compact) {
    return (
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          {noNumber ? (
            <div className="flex-1 rounded-lg border border-dashed border-gray-300 bg-gray-50 px-3 py-2 text-sm text-gray-500">
              No number given
            </div>
          ) : (
            <input
              type="tel"
              inputMode="numeric"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="9876543210"
              maxLength={14}
              aria-invalid={!!error || undefined}
              className={cn(
                'min-w-0 flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500',
                error ? 'border-red-400' : 'border-gray-300',
                inputClassName
              )}
            />
          )}
          <label className="flex shrink-0 cursor-pointer items-center gap-1.5 text-xs text-gray-600">
            <input
              type="checkbox"
              checked={noNumber}
              onChange={(e) => onNoNumberChange(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-gray-300"
            />
            No number
          </label>
        </div>
        {!noNumber && error && <p className="text-xs text-red-600">{error}</p>}
      </div>
    )
  }

  const option = (active: boolean) =>
    cn(
      'flex-1 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
      active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'
    )

  return (
    <div className="space-y-2">
      <div role="radiogroup" aria-label="Phone number" className="flex gap-1 rounded-lg bg-gray-100 p-1">
        <button type="button" role="radio" aria-checked={!noNumber} onClick={() => onNoNumberChange(false)} className={option(!noNumber)}>
          Has phone number
        </button>
        <button type="button" role="radio" aria-checked={noNumber} onClick={() => onNoNumberChange(true)} className={option(noNumber)}>
          No number given
        </button>
      </div>

      {noNumber ? (
        <p className="text-xs text-gray-500">Call and WhatsApp won&apos;t be available until a number is added.</p>
      ) : (
        <>
          <input
            type="tel"
            inputMode="numeric"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="9876543210"
            maxLength={14}
            aria-invalid={!!error || undefined}
            className={cn(
              'w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500',
              error ? 'border-red-400' : 'border-gray-300',
              inputClassName
            )}
          />
          {error && <p className="text-xs text-red-600">{error}</p>}
        </>
      )}
    </div>
  )
}
