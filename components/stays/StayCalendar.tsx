'use client'

import { useState } from 'react'
import {
  addMonths,
  subMonths,
  addWeeks,
  subWeeks,
  addDays,
  subDays,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { STAY_STATUS_LABELS } from '@/lib/utils'
import { EditStayModal } from './EditStayModal'
import type { Stay } from '@/types'

type ViewMode = 'month' | 'week' | 'day'

const STATUS_COLORS: Record<string, string> = {
  confirmed: 'bg-sky-100 text-sky-800 border-sky-200',
  checked_in: 'bg-amber-100 text-amber-800 border-amber-200',
  checked_out: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  cancelled: 'bg-red-100 text-red-800 border-red-200',
}

/** A stay occupies the nights from check-in (inclusive) to check-out (exclusive). */
function stayCoversDay(stay: Stay, day: Date): boolean {
  if (stay.status === 'cancelled') return false
  const d = format(day, 'yyyy-MM-dd')
  return stay.check_in_date <= d && d < stay.check_out_date
}

function stayArrivesDay(stay: Stay, day: Date): boolean {
  return stay.check_in_date === format(day, 'yyyy-MM-dd')
}

export function StayCalendar({ stays }: { stays: Stay[] }) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [viewMode, setViewMode] = useState<ViewMode>('month')
  const [selectedStay, setSelectedStay] = useState<Stay | null>(null)

  function handlePrev() {
    if (viewMode === 'month') setCurrentDate((d) => subMonths(d, 1))
    else if (viewMode === 'week') setCurrentDate((d) => subWeeks(d, 1))
    else setCurrentDate((d) => subDays(d, 1))
  }

  function handleNext() {
    if (viewMode === 'month') setCurrentDate((d) => addMonths(d, 1))
    else if (viewMode === 'week') setCurrentDate((d) => addWeeks(d, 1))
    else setCurrentDate((d) => addDays(d, 1))
  }

  const monthStart = startOfMonth(currentDate)
  const monthEnd = endOfMonth(currentDate)
  const monthDays = eachDayOfInterval({
    start: startOfWeek(monthStart, { weekStartsOn: 1 }),
    end: endOfWeek(monthEnd, { weekStartsOn: 1 }),
  })

  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 })
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 })
  const weekDays = eachDayOfInterval({ start: weekStart, end: weekEnd })

  function dayStays(day: Date) {
    return stays.filter((s) => stayCoversDay(s, day))
  }

  function dayArrivals(day: Date) {
    return stays.filter((s) => stayArrivesDay(s, day))
  }

  return (
    <div className="space-y-4">
      {selectedStay && <EditStayModal stay={selectedStay} onClose={() => setSelectedStay(null)} />}

      {/* Calendar Control Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between bg-white p-4 rounded-xl border border-gray-100 shadow-xs">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setCurrentDate(new Date())}
            className="rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-gray-50 transition-colors"
          >
            Today
          </button>
          <div className="flex items-center border border-gray-200 rounded-lg bg-white">
            <button onClick={handlePrev} className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-l-lg" title="Previous">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button onClick={handleNext} className="p-1.5 text-gray-600 hover:bg-gray-50 rounded-r-lg" title="Next">
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <h2 className="text-sm font-bold text-gray-900 ml-2">
            {viewMode === 'month' && format(currentDate, 'MMMM yyyy')}
            {viewMode === 'week' && `${format(weekStart, 'd MMM')} – ${format(weekEnd, 'd MMM yyyy')}`}
            {viewMode === 'day' && format(currentDate, 'EEEE, d MMMM yyyy')}
          </h2>
        </div>

        <div className="flex items-center rounded-lg border border-gray-200 bg-gray-50 p-1 text-xs font-semibold">
          {(['month', 'week', 'day'] as ViewMode[]).map((m) => (
            <button
              key={m}
              onClick={() => setViewMode(m)}
              className={`px-3 py-1 rounded-md capitalize transition-all ${
                viewMode === m ? 'bg-white text-brand-deep shadow-xs' : 'text-gray-600 hover:text-gray-900'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {/* MONTH VIEW */}
      {viewMode === 'month' && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50/70 text-center text-xs font-semibold text-gray-500 uppercase tracking-wide py-2.5">
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => (
              <div key={d}>{d}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
            {monthDays.map((day) => {
              const inMonth = isSameMonth(day, currentDate)
              const isToday = isSameDay(day, new Date())
              const covering = dayStays(day)
              const arrivals = dayArrivals(day)

              return (
                <div
                  key={day.toISOString()}
                  className={`min-h-[110px] p-2 transition-colors ${!inMonth ? 'bg-gray-50/40 text-gray-300' : 'bg-white'}`}
                >
                  <div className="flex items-center justify-between mb-1.5">
                    <span
                      className={`inline-flex items-center justify-center rounded-full w-6 h-6 text-xs font-bold ${
                        isToday ? 'bg-brand text-white' : inMonth ? 'text-gray-900' : 'text-gray-400'
                      }`}
                    >
                      {format(day, 'd')}
                    </span>
                    {covering.length > 0 && (
                      <span className="text-[10px] font-semibold text-gray-400">
                        {covering.length} in-house{arrivals.length ? ` · ${arrivals.length} in` : ''}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 overflow-y-auto max-h-[85px]">
                    {covering.map((stay) => (
                      <button
                        key={stay.id}
                        onClick={() => setSelectedStay(stay)}
                        className={`w-full text-left p-1.5 rounded border text-[11px] font-medium truncate transition-all hover:scale-[1.02] shadow-2xs ${
                          STATUS_COLORS[stay.status] || 'bg-gray-100 text-gray-800'
                        }`}
                      >
                        <div className="font-bold truncate">{stay.guest?.name || 'Guest'}</div>
                        <div className="text-[10px] opacity-80 truncate">
                          {stay.room_package || 'Room not set'}
                          {stay.check_in_date === format(day, 'yyyy-MM-dd') ? ' · arrival' : ''}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* WEEK VIEW */}
      {viewMode === 'week' && (
        <div className="bg-white rounded-xl border border-gray-100 shadow-xs overflow-hidden">
          <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50/70 text-center text-xs font-semibold text-gray-500 py-2.5">
            {weekDays.map((day) => {
              const isToday = isSameDay(day, new Date())
              return (
                <div key={day.toISOString()} className={isToday ? 'text-brand-deep font-bold' : ''}>
                  <div>{format(day, 'EEE')}</div>
                  <div className="text-sm">{format(day, 'd MMM')}</div>
                </div>
              )
            })}
          </div>
          <div className="grid grid-cols-7 divide-x divide-gray-100 min-h-[400px]">
            {weekDays.map((day) => {
              const covering = dayStays(day)
              return (
                <div key={day.toISOString()} className="p-2 space-y-1.5 bg-white">
                  {covering.length === 0 ? (
                    <div className="text-[11px] text-gray-300 text-center py-8">No stays</div>
                  ) : (
                    covering.map((stay) => (
                      <button
                        key={stay.id}
                        onClick={() => setSelectedStay(stay)}
                        className={`w-full text-left p-2 rounded-lg border text-xs font-medium space-y-0.5 transition-all hover:scale-[1.02] shadow-2xs ${
                          STATUS_COLORS[stay.status] || 'bg-gray-100'
                        }`}
                      >
                        <div className="font-bold text-gray-900 truncate">{stay.guest?.name}</div>
                        <div className="text-[10px] opacity-75 truncate">{stay.room_package || 'Room not set'}</div>
                        {stay.check_in_date === format(day, 'yyyy-MM-dd') && <div className="text-[10px] font-semibold">Arrival</div>}
                      </button>
                    ))
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* DAY VIEW */}
      {viewMode === 'day' && (
        <div className="bg-white rounded-xl border border-gray-100 p-5 shadow-xs space-y-4">
          <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400">
            Stays for {format(currentDate, 'MMMM d, yyyy')}
          </h3>
          {(() => {
            const covering = dayStays(currentDate)
            if (covering.length === 0) {
              return <div className="py-12 text-center text-gray-400 text-xs">No stays for this day.</div>
            }
            return (
              <div className="space-y-3">
                {covering.map((stay) => (
                  <div
                    key={stay.id}
                    onClick={() => setSelectedStay(stay)}
                    className="flex items-center justify-between rounded-xl border border-gray-100 p-4 hover:border-brand/40 hover:bg-brand-tint/30 transition-all cursor-pointer shadow-2xs"
                  >
                    <div>
                      <h4 className="font-bold text-gray-900 text-sm">{stay.guest?.name}</h4>
                      <div className="flex items-center gap-3 text-xs text-gray-500 mt-0.5">
                        <span>{format(parseISO(stay.check_in_date), 'd MMM')} → {format(parseISO(stay.check_out_date), 'd MMM')}</span>
                        <span>{stay.room_package || 'Room not set'}</span>
                        {stay.host_name ? <span>Host {stay.host_name}</span> : null}
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold border ${STATUS_COLORS[stay.status]}`}>
                      {STAY_STATUS_LABELS[stay.status]}
                    </span>
                  </div>
                ))}
              </div>
            )
          })()}
        </div>
      )}
    </div>
  )
}
