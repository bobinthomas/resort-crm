/** After marking "Call made", when is the next follow-up due? */
export const MS_DEADLINE_AFTER_CALL_MADE = 24 * 60 * 60 * 1000

/** After logging another touch while still in call_made, extend runway */
export const MS_DEADLINE_AFTER_LOG_TOUCH = 72 * 60 * 60 * 1000

export function followUpDueAfterCallMade(from: Date = new Date()): string {
  return new Date(from.getTime() + MS_DEADLINE_AFTER_CALL_MADE).toISOString()
}

export function followUpDueAfterLogTouch(from: Date = new Date()): string {
  return new Date(from.getTime() + MS_DEADLINE_AFTER_LOG_TOUCH).toISOString()
}
