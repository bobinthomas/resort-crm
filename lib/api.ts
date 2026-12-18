import type { DashboardResponse } from '@/types'

export type CustomRange = { from: string; to: string }

export async function fetchDashboard(
  range: string,
  source: string,
  demo?: string | null,
  custom?: CustomRange | null
) {
  const params = new URLSearchParams()
  if (range) params.set('range', range)
  if (range === 'custom' && custom) {
    params.set('from', custom.from)
    params.set('to', custom.to)
  }
  if (source) params.set('source', source)
  if (demo === 'empty') params.set('demo', 'empty')

  const response = await fetch(`/api/dashboard?${params.toString()}`, { cache: 'no-store' })

  if (!response.ok) {
    let detail = 'Failed to load dashboard data'
    try {
      const body = (await response.json()) as { error?: string }
      if (body?.error) detail = body.error
    } catch {
      // ignore
    }
    throw new Error(detail)
  }

  return (await response.json()) as DashboardResponse
}
