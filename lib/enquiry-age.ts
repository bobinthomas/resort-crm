import { parseDbDate } from './utils'

/** Enquiry age from when it came in (`enquiryReceivedAt`): green under 3d, amber 3–7d, red over 7d. */
export type EnquiryAgeTier = 'fresh' | 'warm' | 'stale'

export function enquiryAgeTier(receivedAt: string): EnquiryAgeTier {
  const days = (Date.now() - parseDbDate(receivedAt).getTime()) / 86_400_000
  if (days < 3) return 'fresh'
  if (days <= 7) return 'warm'
  return 'stale'
}

export function enquiryAgePillClass(tier: EnquiryAgeTier): string {
  switch (tier) {
    case 'fresh':
      return 'bg-green-tint text-green'
    case 'warm':
      return 'bg-amber-tint text-[#92400e]'
    default:
      return 'bg-red-tint text-red'
  }
}

export function enquiryAgeLabel(receivedAt: string): string {
  const days = Math.floor((Date.now() - parseDbDate(receivedAt).getTime()) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return '1d'
  return `${days}d`
}
