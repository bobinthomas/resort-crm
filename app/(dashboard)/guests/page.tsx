import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { GuestList } from '@/components/guests/GuestList'
import { DateRangeFilter } from '@/components/filters/DateRangeFilter'
import { GuestActionsMenu } from '@/components/guests/GuestActionsMenu'
import { endOfTenantDay, isYyyyMmDd, startOfTenantDay } from '@/lib/date-range'
import { getD1 } from '@/lib/guest-tags'
import type { Guest } from '@/types'

type Props = {
  searchParams: Promise<{ from?: string; to?: string }>
}

export default async function GuestsPage({ searchParams }: Props) {
  const { from, to } = await searchParams
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const { data: profile } = user
    ? await supabase.from('profiles').select('tenant_id').eq('id', user.id).single()
    : { data: null }
  const tenantId = profile?.tenant_id as string | undefined

  let query = supabase.from('guests').select('*').order('created_at', { ascending: false })

  if (isYyyyMmDd(from) && isYyyyMmDd(to)) {
    query = query.gte('created_at', startOfTenantDay(from)).lte('created_at', endOfTenantDay(to))
  } else if (isYyyyMmDd(from)) {
    query = query.gte('created_at', startOfTenantDay(from))
  } else if (isYyyyMmDd(to)) {
    query = query.lte('created_at', endOfTenantDay(to))
  }

  const { data: guestRows } = await query
  let guests = (guestRows ?? []) as Guest[]

  // Attach tag names from guest_tags so the list and drawer show them.
  if (tenantId && guests.length > 0) {
    try {
      const { results } = await getD1()
        .prepare(
          `SELECT gt.guest_id, t.name FROM guest_tags gt
           JOIN tags t ON t.id = gt.tag_id AND t.tenant_id = gt.tenant_id
           WHERE gt.tenant_id = ?`
        )
        .bind(tenantId)
        .all()
      const byGuest = new Map<string, string[]>()
      for (const row of (results ?? []) as { guest_id: string; name: string }[]) {
        const list = byGuest.get(row.guest_id) ?? []
        list.push(row.name)
        byGuest.set(row.guest_id, list)
      }
      guests = guests.map((g) => ({ ...g, tags: byGuest.get(g.id) ?? [] }))
    } catch (e) {
      console.error('[guests page] tag load', e)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Guests</h1>
          <p className="text-sm text-gray-500 mt-1">{guests.length} guests in view</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <GuestActionsMenu />
        </div>
      </div>

      <Suspense fallback={<div className="h-20 rounded-xl bg-gray-50 animate-pulse" />}>
        <DateRangeFilter hrefBase="/guests" dateLabel="Added date" />
      </Suspense>

      <GuestList guests={guests} />
    </div>
  )
}
