'use client'

import { useMemo } from 'react'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { Activity, CheckCheck, Target, Calendar, BellRing } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useDateRange } from '@/hooks/useDateRange'
import { useSourceFilter } from '@/hooks/useSourceFilter'
import { useDashboard } from '@/hooks/useDashboard'
import { useGrowthDashboardShortcuts } from '@/hooks/useGrowthDashboardShortcuts'
import { TopBar } from '@/components/layout/TopBar'
import { KpiStrip } from '@/components/dashboard/KpiStrip'
import { SourceChart } from '@/components/dashboard/SourceChart'
import { Funnel } from '@/components/dashboard/Funnel'
import { TodayTab } from '@/components/dashboard/TodayTab'
import { TreatmentBreakdownWidget } from '@/components/dashboard/TreatmentBreakdownWidget'
import { EmptyState } from '@/components/dashboard/EmptyState'
import { compactNumber, formatPercent, formatPercentPoints, csvFilename } from '@/lib/formatters'
import type { DashboardResponse } from '@/types'

const kpiConfig = [
  {
    label: 'Total Enquiries',
    icon: Activity,
    tint: '#e8f0fe',
    color: '#1f6feb',
    dataKey: 'totalEnquiries' as const,
  },
  {
    label: 'Converted',
    icon: CheckCheck,
    tint: '#dcfce7',
    color: '#16a34a',
    dataKey: 'converted' as const,
  },
  {
    label: 'Conversion Rate',
    icon: Target,
    tint: '#ede9fe',
    color: '#7c3aed',
    dataKey: 'conversionRate' as const,
    isRate: true,
  },
  {
    label: 'Stays',
    icon: Calendar,
    tint: '#dbeafe',
    color: '#1f6feb',
    dataKey: 'stays' as const,
  },
  {
    label: 'Cancelled stays',
    icon: BellRing,
    tint: '#fee2e2',
    color: '#dc2626',
    dataKey: 'cancelledStays' as const,
    reverseDelta: true,
  },
]

function escapeCsv(value: string) {
  if (/[,"\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`
  }
  return value
}

function makeCsv(data: DashboardResponse) {
  const rows = [
    ['Metric', 'Value', 'Delta', 'Series'],
    ...Object.entries(data.kpis).map(([key, metric]) => [
      key,
      metric.value?.toString() ?? '—',
      metric.delta.toString(),
      metric.series.join(' | '),
    ]),
    [],
    ['Source', 'Calls', 'Conversions', 'Conversion Rate'],
    ...data.bySource.map((item) => [
      item.source,
      item.calls.toString(),
      item.converted.toString(),
      item.calls ? `${Math.round((item.converted / item.calls) * 100)}%` : '—',
    ]),
    [],
    ['Funnel stage', 'Value', 'Percentage'],
    ...data.funnel.map((step) => [step.stage, step.value.toString(), `${Math.round(step.pct * 100)}%`]),
  ]

  return rows.map((row) => row.map(escapeCsv).join(',')).join('\n')
}

type Tab = 'today' | 'performance'

const TABS: Array<{ key: Tab; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'performance', label: 'Performance' },
]

/** Dashboard: Today (what to do now, by role) and Performance (trends for a date range). */
export default function DashboardPage() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const tab: Tab = searchParams.get('tab') === 'performance' ? 'performance' : 'today'

  const hrefFor = (key: Tab) => {
    const params = new URLSearchParams(searchParams.toString())
    if (key === 'today') params.delete('tab')
    else params.set('tab', key)
    const qs = params.toString()
    return qs ? `${pathname}?${qs}` : pathname
  }

  return (
    <div className="min-h-0 text-ink">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <h1 className="text-xl font-bold leading-tight text-ink sm:text-[22px]">Dashboard</h1>
        <nav className="inline-flex self-start rounded-control border border-line bg-white p-0.5" role="tablist" aria-label="Dashboard view">
          {TABS.map((t) => (
            <Link
              key={t.key}
              href={hrefFor(t.key)}
              scroll={false}
              role="tab"
              aria-selected={tab === t.key}
              className={cn(
                'rounded-[6px] px-4 py-1.5 text-[13px] font-semibold transition-colors',
                tab === t.key ? 'bg-brand text-white' : 'text-ink-2 hover:bg-line-2 hover:text-ink'
              )}
            >
              {t.label}
            </Link>
          ))}
        </nav>
      </div>
      {tab === 'today' ? <TodayTab /> : <PerformanceTab />}
    </div>
  )
}

function PerformanceTab() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const demo = searchParams.get('demo')
  useGrowthDashboardShortcuts()
  const {
    range,
    label: rangeLabel,
    custom: customRange,
    setRange,
    setCustomRange,
    options: rangeOptions,
  } = useDateRange()
  const { source, setSource, options: sourceOptions } = useSourceFilter()
  const { data, isLoading, isFetching, error, isEmpty } = useDashboard(range, source, demo, customRange)

  const summary = useMemo(() => {
    if (!data) return 'Loading enquiry performance…'
    const tl = data.kpis.totalEnquiries.value
    const enquiryWord = tl === 1 ? 'enquiry' : 'enquiries'
    // Custom labels are dates ("3 Sep – 16 Sep"); only the preset names read better lowercased.
    const period = customRange ? rangeLabel : rangeLabel.toLowerCase()
    return `${tl == null ? '—' : compactNumber(tl)} ${enquiryWord} (${period}) · ${formatPercent(data.kpis.conversionRate.value)} conversion · vs ${formatPercentPoints(data.kpis.conversionRate.delta)} last period`
  }, [data, rangeLabel, customRange])

  const cards = useMemo(
    () =>
      data
        ? kpiConfig.map((config) => {
            const metric = data.kpis[config.dataKey]
            return {
              icon: config.icon,
              label: config.label,
              value: metric.value,
              delta: metric.delta,
              tint: config.tint,
              color: config.color,
              sparklineData: metric.series,
              reverseDelta: config.reverseDelta,
              isRate: config.isRate,
            }
          })
        : [],
    [data]
  )

  const exportCsv = () => {
    if (!data) return
    const csv = makeCsv(data)
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = csvFilename(range)
    link.click()
    URL.revokeObjectURL(url)
  }

  const handleCardClick = (label: string) => {
    if (label === 'Total Enquiries' || label === 'Converted') router.push('/enquiries')
    if (label === 'Conversion Rate') router.push('/enquiries')
    if (label === 'Stays' || label === 'Cancelled stays') router.push('/stays')
  }

  const showBlockSkeleton = isLoading && !data
  const panelBusy = isFetching && !!data

  return (
    <div className="min-h-0 text-ink">
      <div className="flex flex-col gap-4">
        <TopBar
          summary={summary}
          rangeOptions={rangeOptions}
          sourceOptions={sourceOptions}
          activeRange={range}
          activeSource={source}
          customRange={customRange}
          onRangeChange={setRange}
          onCustomRangeChange={setCustomRange}
          onSourceChange={setSource}
          onExport={exportCsv}
          exportDisabled={!data || isEmpty}
        />

        {error ? (
          <div className="rounded-panel border border-red-200 bg-white p-8 text-red-700">{error}</div>
        ) : isEmpty && data ? (
          <EmptyState />
        ) : (
          <>
            <KpiStrip
              items={cards}
              onCardClick={handleCardClick}
              skeleton={showBlockSkeleton}
            />

            <div
              className={cn(
                'grid grid-cols-1 gap-4 xl:grid-cols-[1.15fr_1fr]',
                panelBusy && 'opacity-80 transition-opacity'
              )}
            >
              {showBlockSkeleton ? (
                <>
                  <div className="h-[320px] animate-pulse rounded-panel border border-line-2 bg-line-2" />
                  <div className="h-[320px] animate-pulse rounded-panel border border-line-2 bg-line-2" />
                </>
              ) : data ? (
                <>
                  <SourceChart data={data.bySource} selectedSource={source} onSelectSource={setSource} />
                  <Funnel items={data.funnel} deltaPoints={data.kpis.conversionRate.delta} />
                </>
              ) : null}
            </div>

            {data && <TreatmentBreakdownWidget items={data.byInterest ?? []} />}
          </>
        )}
      </div>
    </div>
  )
}
