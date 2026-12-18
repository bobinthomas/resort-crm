export function compactNumber(value: number | null | undefined) {
  if (value == null) return '—'
  if (value < 1000) return String(value)
  return Intl.NumberFormat('en', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(value)
}

export function formatPercent(value: number | null | undefined, precision = 1) {
  if (value == null) return '—'
  return `${(value * 100).toFixed(precision).replace(/\.0+$/, '')}%`
}

export function formatPercentPoints(value: number | null | undefined, precision = 1) {
  if (value == null) return '—'
  return `${(value * 100).toFixed(precision).replace(/\.0+$/, '')}pp`
}

export function relativeTimeLabel(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const minute = 1000 * 60
  const hour = minute * 60
  const day = hour * 24

  if (diff < minute) return 'just now'
  if (diff < hour) return `${Math.floor(diff / minute)}m ago`
  if (diff < day) return `${Math.floor(diff / hour)}h ago`
  return `${Math.floor(diff / day)}d ago`
}

export function csvFilename(range: string) {
  const today = new Date().toISOString().slice(0, 10)
  return `resortflow-growth-${range}-${today}.csv`
}
