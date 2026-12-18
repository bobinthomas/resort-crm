import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { buildDashboardPayload } from '@/lib/dashboard-payload'

export async function GET(request: Request) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const url = new URL(request.url)

  if (url.searchParams.get('demo') === 'empty') {
    const z = { value: 0, delta: 0, series: [0, 0, 0, 0, 0, 0, 0] }
    return NextResponse.json({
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
    })
  }

  const range = url.searchParams.get('range')
  const source = url.searchParams.get('source')
  const from = url.searchParams.get('from') ?? undefined
  const to = url.searchParams.get('to') ?? undefined

  const { payload, error } = await buildDashboardPayload(supabase, auth.tenantId, range, source, from, to)
  if (error) {
    return NextResponse.json({ error }, { status: 500 })
  }

  return NextResponse.json(payload)
}
