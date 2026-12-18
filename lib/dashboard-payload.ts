type SupabaseClient = any
import {
  bucketIndex,
  cumulativeSeries,
  resolveDashboardRange,
  safeRatioDelta,
} from '@/lib/dashboard-range'
import { dashboardSourceParamToDbSource } from '@/lib/dashboard-source'
import { enquiryReceivedAt } from '@/lib/utils'
import { tenantDateOf } from '@/lib/date-range'
import type { DashboardResponse } from '@/types'
import type { EnquirySource } from '@/types'

type EnquiryRow = {
  id: string
  source: string
  status: string
  guest_name: string
  phone?: string
  room_or_package_interest?: string
  follow_up_due_at?: string | null
  received_at?: string | null
  created_at: string
  converted_guest_id: string | null
}

type StayRow = { id: string; status: string; check_in_date: string; guest_id: string }

function emptyPayload(): DashboardResponse {
  const z = { value: 0 as number | null, delta: 0, series: [0, 0, 0, 0, 0, 0, 0] }
  return {
    kpis: {
      totalEnquiries: { ...z },
      converted: { ...z },
      conversionRate: { ...z },
      stays: { ...z },
      cancelledStays: { ...z },
    },
    bySource: [],
    byInterest: [],
    funnel: [
      { stage: 'Enquiries', value: 0, pct: 1 },
      { stage: 'Contacted', value: 0, pct: 0 },
      { stage: 'Interested', value: 0, pct: 0 },
      { stage: 'Converted', value: 0, pct: 0 },
    ],
  }
}

async function fetchEnquiries(
  supabase: SupabaseClient,
  tenantId: string,
  fromIso: string,
  toIso: string,
  source: EnquirySource | null
) {
  let q = supabase
    .from('enquiries')
    .select('id, source, status, guest_name, phone, room_or_package_interest, follow_up_due_at, received_at, created_at, converted_guest_id')
    .eq('tenant_id', tenantId)
    .gte('received_at', fromIso)
    .lte('received_at', toIso)
  if (source) q = q.eq('source', source)
  const { data, error } = await q
  return { rows: (data ?? []) as EnquiryRow[], error }
}

async function fetchStays(supabase: SupabaseClient, tenantId: string, fromIso: string, toIso: string) {
  const { data, error } = await supabase
    .from('stays')
    .select('id, status, check_in_date, guest_id')
    .eq('tenant_id', tenantId)
    .gte('check_in_date', tenantDateOf(fromIso))
    .lte('check_in_date', tenantDateOf(toIso))
  return { rows: (data ?? []) as StayRow[], error }
}

function buildBySource(rows: EnquiryRow[]) {
  const map = new Map<string, { calls: number; converted: number }>()
  for (const r of rows) {
    const cur = map.get(r.source) ?? { calls: 0, converted: 0 }
    cur.calls += 1
    if (r.status === 'converted') cur.converted += 1
    map.set(r.source, cur)
  }
  return [...map.entries()]
    .map(([source, v]) => ({ source, calls: v.calls, converted: v.converted }))
    .sort((a, b) => b.calls - a.calls)
}

function buildByInterest(rows: EnquiryRow[]) {
  const map = new Map<string, number>()
  for (const r of rows) {
    const t = r.room_or_package_interest || 'Unspecified'
    map.set(t, (map.get(t) ?? 0) + 1)
  }
  return [...map.entries()]
    .map(([interest, count]) => ({ treatment: interest, count }))
    .sort((a, b) => b.count - a.count)
}

function sparklineFromDates(
  rows: EnquiryRow[],
  fromIso: string,
  toIso: string,
  predicate: (r: EnquiryRow) => boolean
): number[] {
  const fromMs = new Date(fromIso).getTime()
  const toMs = new Date(toIso).getTime()
  const buckets = new Array(7).fill(0)
  for (const r of rows) {
    if (!predicate(r)) continue
    const idx = bucketIndex(enquiryReceivedAt(r), fromMs, toMs)
    if (idx != null) buckets[idx] += 1
  }
  return cumulativeSeries(buckets)
}

function sparklineConversionRate(rows: EnquiryRow[], fromIso: string, toIso: string): number[] {
  const fromMs = new Date(fromIso).getTime()
  const toMs = new Date(toIso).getTime()
  const tot = new Array(7).fill(0)
  const conv = new Array(7).fill(0)
  for (const r of rows) {
    const idx = bucketIndex(enquiryReceivedAt(r), fromMs, toMs)
    if (idx == null) continue
    tot[idx] += 1
    if (r.status === 'converted') conv[idx] += 1
  }
  const out: number[] = []
  let cTot = 0
  let cConv = 0
  for (let i = 0; i < 7; i++) {
    cTot += tot[i]
    cConv += conv[i]
    out.push(cTot ? Math.min(1, cConv / cTot) : 0)
  }
  return out
}

function buildFunnel(cohort: EnquiryRow[]): DashboardResponse['funnel'] {
  const captured = cohort.length
  const contacted = cohort.filter((r) => r.status !== 'new').length
  const interested = cohort.filter((r) => ['interested', 'follow_up', 'converted'].includes(r.status)).length
  const converted = cohort.filter((r) => r.status === 'converted').length

  const pct = (n: number) => (captured ? Math.min(1, n / captured) : 0)

  return [
    { stage: 'Enquiries', value: captured, pct: 1 },
    { stage: 'Contacted', value: contacted, pct: pct(contacted) },
    { stage: 'Interested', value: interested, pct: pct(interested) },
    { stage: 'Converted', value: converted, pct: pct(converted) },
  ]
}

export async function buildDashboardPayload(
  supabase: SupabaseClient,
  tenantId: string,
  rangeParam: string | null,
  sourceParam: string | null,
  customFrom?: string,
  customTo?: string
): Promise<{ payload: DashboardResponse; error?: string }> {
  const resolved = resolveDashboardRange(rangeParam, customFrom, customTo)
  const source = dashboardSourceParamToDbSource(sourceParam)

  const [
    { rows: curEnquiriesScoped, error: e1 },
    { rows: curEnquiriesAllSources, error: e1b },
    { rows: prevEnquiriesScoped, error: e2 },
    { rows: curStay, error: e3 },
    { rows: prevStay, error: e4 },
  ] = await Promise.all([
    fetchEnquiries(supabase, tenantId, resolved.fromIso, resolved.toIso, source),
    fetchEnquiries(supabase, tenantId, resolved.fromIso, resolved.toIso, null),
    fetchEnquiries(supabase, tenantId, resolved.prevFromIso, resolved.prevToIso, source),
    fetchStays(supabase, tenantId, resolved.fromIso, resolved.toIso),
    fetchStays(supabase, tenantId, resolved.prevFromIso, resolved.prevToIso),
  ])

  if (e1 || e1b || e2) {
    return { payload: emptyPayload(), error: e1?.message ?? e1b?.message ?? e2?.message ?? 'Failed to load enquiries' }
  }
  if (e3 || e4) {
    return { payload: emptyPayload(), error: e3?.message ?? e4?.message ?? 'Failed to load stays' }
  }

  const total = curEnquiriesScoped.length
  const converted = curEnquiriesScoped.filter((r) => r.status === 'converted').length
  const prevTotal = prevEnquiriesScoped.length
  const prevConverted = prevEnquiriesScoped.filter((r) => r.status === 'converted').length

  const rate = total ? converted / total : 0
  const prevRate = prevTotal ? prevConverted / prevTotal : 0

  const stayTotal = curStay.length
  const stayCancelled = curStay.filter((s) => s.status === 'cancelled').length
  const prevStayTotal = prevStay.length
  const prevCancelled = prevStay.filter((s) => s.status === 'cancelled').length

  const funnel = buildFunnel(curEnquiriesScoped)
  const bySource = buildBySource(curEnquiriesAllSources)
  const byInterest = buildByInterest(curEnquiriesAllSources)

  const staySparkline = (onlyCancelled: boolean) => {
    const fromMs = new Date(resolved.fromIso).getTime()
    const toMs = new Date(resolved.toIso).getTime()
    const buckets = new Array(7).fill(0)
    for (const s of curStay) {
      if (onlyCancelled && s.status !== 'cancelled') continue
      const idx = bucketIndex(`${s.check_in_date}T12:00:00.000Z`, fromMs, toMs)
      if (idx != null) buckets[idx] += 1
    }
    return cumulativeSeries(buckets)
  }

  const payload: DashboardResponse = {
    kpis: {
      totalEnquiries: {
        value: total,
        delta: safeRatioDelta(total, prevTotal),
        series: sparklineFromDates(curEnquiriesScoped, resolved.fromIso, resolved.toIso, () => true),
      },
      converted: {
        value: converted,
        delta: safeRatioDelta(converted, prevConverted),
        series: sparklineFromDates(
          curEnquiriesScoped,
          resolved.fromIso,
          resolved.toIso,
          (r) => r.status === 'converted'
        ),
      },
      conversionRate: {
        value: rate,
        delta: rate - prevRate,
        series: sparklineConversionRate(curEnquiriesScoped, resolved.fromIso, resolved.toIso),
      },
      stays: {
        value: stayTotal,
        delta: safeRatioDelta(stayTotal, prevStayTotal),
        series: staySparkline(false),
      },
      cancelledStays: {
        value: stayCancelled,
        delta: safeRatioDelta(stayCancelled, prevCancelled),
        series: staySparkline(true),
      },
    },
    bySource,
    byInterest,
    funnel,
  }

  return { payload }
}
