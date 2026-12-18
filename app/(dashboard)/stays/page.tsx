import { Suspense } from 'react'
import { createClient } from '@/lib/supabase/server'
import { StayList } from '@/components/stays/StayList'
import { AddStayButton } from '@/components/stays/AddStayButton'
import { DateRangeFilter } from '@/components/filters/DateRangeFilter'
import { StayCalendar } from '@/components/stays/StayCalendar'
import { StayViewToggle } from '@/components/stays/StayViewToggle'
import { tenantDateOf, isYyyyMmDd } from '@/lib/date-range'
import { endOfMonth, format, parse, startOfMonth } from 'date-fns'
import type { Stay } from '@/types'

type Props = {
  searchParams: Promise<{
    from?: string
    to?: string
    view?: string
    month?: string
    apptId?: string
  }>
}

export default async function StaysPage({ searchParams }: Props) {
  const { from, to, view, month, apptId } = await searchParams
  const supabase = await createClient()
  const today = tenantDateOf()

  if (view === 'calendar') {
    const monthStr = month && /^\d{4}-\d{2}$/.test(month) ? month : format(new Date(), 'yyyy-MM')
    const base = parse(`${monthStr}-01`, 'yyyy-MM-dd', new Date())
    const first = format(startOfMonth(base), 'yyyy-MM-dd')
    const last = format(endOfMonth(base), 'yyyy-MM-dd')

    const { data: stays } = await supabase
      .from('stays')
      .select('*, guest:guests(name, phone)')
      .lte('check_in_date', last)
      .gte('check_out_date', first)
      .order('check_in_date', { ascending: true })

    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Stays Calendar</h1>
            <p className="text-sm text-gray-500 mt-1">Arrivals, in-house guests and departures by month, week or day.</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Suspense fallback={<div className="h-9 w-[180px] rounded-lg bg-gray-100 animate-pulse" />}>
              <StayViewToggle />
            </Suspense>
            <AddStayButton />
          </div>
        </div>

        <StayCalendar stays={(stays ?? []) as Stay[]} />
      </div>
    )
  }

  let query = supabase
    .from('stays')
    .select('*, guest:guests(name, phone)')
    .order('check_in_date', { ascending: true })

  const hasRange = isYyyyMmDd(from) || isYyyyMmDd(to)

  if (isYyyyMmDd(from) && isYyyyMmDd(to)) {
    query = query.lte('check_in_date', to).gte('check_out_date', from)
  } else if (isYyyyMmDd(from)) {
    query = query.gte('check_out_date', from)
  } else if (isYyyyMmDd(to)) {
    query = query.lte('check_in_date', to)
  } else {
    // Default: current and upcoming stays (not yet checked out before today).
    query = query.gte('check_out_date', today)
  }

  const { data: stays } = await query
  let list = (stays ?? []) as Stay[]

  // Deep link from global search (?apptId=...) can point outside the default filter.
  if (apptId && !list.some((a) => a.id === apptId)) {
    const { data: linkedStay } = await supabase
      .from('stays')
      .select('*, guest:guests(name, phone)')
      .eq('id', apptId)
      .maybeSingle()
    if (linkedStay) list = [...list, linkedStay as Stay]
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Stays</h1>
          <p className="text-sm text-gray-500 mt-1">
            {hasRange ? 'Filtered by stay date range' : 'Upcoming & current stays with quick status management'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Suspense fallback={<div className="h-9 w-[180px] rounded-lg bg-gray-100 animate-pulse" />}>
            <StayViewToggle />
          </Suspense>
          <AddStayButton />
        </div>
      </div>

      <Suspense fallback={<div className="h-20 rounded-xl bg-gray-50 animate-pulse" />}>
        <DateRangeFilter hrefBase="/stays" dateLabel="Stay dates" />
      </Suspense>

      <StayList stays={list} hasRange={hasRange} />
    </div>
  )
}
