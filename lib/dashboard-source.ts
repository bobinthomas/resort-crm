import type { EnquirySource } from '@/types'

/** URL `source` param → DB `enquiries.source` enum. */
export function dashboardSourceParamToDbSource(param: string | null): EnquirySource | null {
  if (!param || param === 'all') return null
  const p = param.toLowerCase()
  const map: Record<string, EnquirySource> = {
    instagram: 'Instagram',
    google: 'Google',
    referral: 'Referral',
    ota: 'OTA',
    walkin: 'Walk-in',
    website: 'Website Form',
    wom: 'WOM',
    travelportals: 'Travel Portal',
    campaign: 'Campaign',
    others: 'Others',
    whatsapp: 'WhatsApp',
  }
  return map[p] ?? null
}
