import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { EnquiryTable } from '@/components/enquiries/EnquiryTable'
import { EnquiryActionsMenu } from '@/components/enquiries/EnquiryActionsMenu'
import { endOfTenantDay, isYyyyMmDd, startOfTenantDay } from '@/lib/date-range'
import { outcomeFromLabel, type TouchOutcome } from '@/lib/enquiry-next-step'
import type { Enquiry } from '@/types'

type Props = {
  searchParams: Promise<{ range?: string; from?: string; to?: string; enquiryId?: string }>
}

const DAY_MS = 24 * 60 * 60 * 1000

export default async function EnquiriesPage({ searchParams }: Props) {
  const { range, from, to, enquiryId } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()
  if (authError || !user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role, tenant_id').eq('id', user.id).single()
  if (!profile?.tenant_id) redirect('/login')

  const tenantId = profile.tenant_id as string

  let query = supabase
    .from('enquiries')
    .select('*')
    .eq('tenant_id', tenantId)
    .order('received_at', { ascending: false })

  // Filter by when enquiries came in, not when they were typed in: a enquiry from last
  // night entered this morning belongs to last night. Counts and groups on the
  // page all follow this range.
  if (range === 'last24h') {
    query = query.gte('received_at', new Date(Date.now() - DAY_MS).toISOString())
  } else if (isYyyyMmDd(from) && isYyyyMmDd(to)) {
    query = query.gte('received_at', startOfTenantDay(from)).lte('received_at', endOfTenantDay(to))
  } else if (isYyyyMmDd(from)) {
    query = query.gte('received_at', startOfTenantDay(from))
  } else if (isYyyyMmDd(to)) {
    query = query.lte('received_at', endOfTenantDay(to))
  }

  // Latest "how did it go" per enquiry, for the Next step detail line ("last: no reply yet").
  const outcomesQuery = supabase
    .from('enquiry_timeline')
    .select('enquiry_id, payload, created_at')
    .eq('tenant_id', tenantId)
    .eq('event_type', 'touch_outcome')
    .order('created_at', { ascending: false })

  const [{ data: enquiries }, { data: outcomeEvents }] = await Promise.all([query, outcomesQuery])

  const fetchedEnquiries = (enquiries ?? []) as Enquiry[]

  const lastOutcomes: Record<string, TouchOutcome> = {}
  for (const ev of (outcomeEvents ?? []) as { enquiry_id: string; payload: { outcome?: string } | null }[]) {
    if (lastOutcomes[ev.enquiry_id]) continue
    const outcome = outcomeFromLabel(ev.payload?.outcome)
    if (outcome) lastOutcomes[ev.enquiry_id] = outcome
  }

  // Global-search deep link (?enquiryId=...) can point outside the active date
  // range — fetch it so its drawer still opens, without adding it to the list.
  let linkedLead: Enquiry | null = null
  if (enquiryId && !fetchedEnquiries.some((l) => l.id === enquiryId)) {
    const { data } = await supabase
      .from('enquiries')
      .select('*')
      .eq('tenant_id', tenantId)
      .eq('id', enquiryId)
      .maybeSingle()
    linkedLead = (data as Enquiry | null) ?? null
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-semibold tracking-[-0.01em] text-[#16191F] sm:text-[28px] sm:leading-9">Enquiries</h1>
          <p className="text-sm text-[#5A6270]">What needs a call or message today</p>
        </div>
        <EnquiryActionsMenu />
      </div>

      <EnquiryTable enquiries={fetchedEnquiries} lastOutcomes={lastOutcomes} linkedLead={linkedLead} now={Date.now()} />
    </div>
  )
}
