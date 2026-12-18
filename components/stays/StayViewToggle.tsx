'use client'

import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { format } from 'date-fns'
import { cn } from '@/lib/utils'

export function StayViewToggle() {
  const searchParams = useSearchParams()
  const view = searchParams.get('view')
  const isCalendar = view === 'calendar'
  const month = searchParams.get('month') ?? format(new Date(), 'yyyy-MM')
  const calendarHref = `/stays?view=calendar&month=${month}`

  return (
    <div className="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 text-sm shadow-sm">
      <Link
        href="/stays"
        className={cn(
          'rounded-md px-3 py-1.5 font-medium',
          !isCalendar ? 'bg-brand text-white' : 'text-gray-600 hover:bg-gray-50'
        )}
      >
        List
      </Link>
      <Link
        href={calendarHref}
        className={cn(
          'rounded-md px-3 py-1.5 font-medium',
          isCalendar ? 'bg-brand text-white' : 'text-gray-600 hover:bg-gray-50'
        )}
      >
        Calendar
      </Link>
    </div>
  )
}
