'use client'

import { useId } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from 'recharts'
import { PanelHeader } from '@/components/primitives/PanelHeader'

export interface SourceChartRow {
  source: string
  calls: number
  converted: number
}

interface Props {
  data: SourceChartRow[]
  selectedSource: string
  onSelectSource: (source: string) => void
}

const AXIS_TICKS = [0, 40, 80, 120, 160]

function sourceToParam(label: string) {
  const map: Record<string, string> = {
    Instagram: 'instagram',
    Google: 'google',
    Referral: 'referral',
    TikTok: 'tiktok',
    'Walk-in': 'walkin',
    Website: 'website',
  }
  return map[label] ?? 'all'
}

function rowOpacity(selected: string, label: string) {
  if (selected === 'all') return 1
  return sourceToParam(label) === selected ? 1 : 0.3
}

export function SourceChart({ data, selectedSource, onSelectSource }: Props) {
  const tableId = useId().replace(/:/g, '')
  const sorted = [...data].sort((a, b) => b.calls - a.calls)

  if (data.length === 0) {
    return (
      <div className="flex min-h-[300px] items-center justify-center rounded-panel border border-line-2 bg-white p-10 text-center text-sm text-ink-2">
        No data to chart yet.
      </div>
    )
  }

  return (
    <div className="rounded-panel border border-line-2 bg-white p-4 sm:p-5">
      <PanelHeader
        title="Calls vs Conversions by Source"
        subtitle="Where your highest-converting enquiries come from"
        actions={
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <span className="rounded-full bg-brand-tint px-2 sm:px-2.5 py-0.5 text-[10.5px] sm:text-[11px] font-semibold text-brand-deep">
              Calls
            </span>
            <span className="rounded-full bg-violet-tint px-2 sm:px-2.5 py-0.5 text-[10.5px] sm:text-[11px] font-semibold text-violet">
              Conversions
            </span>
          </div>
        }
      />

      <div
        className="mt-4 sm:mt-5 h-[320px]"
        role="img"
        aria-label="Calls versus conversions by marketing source"
        aria-describedby={tableId}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={sorted}
            layout="vertical"
            margin={{ top: 0, right: 24, left: 0, bottom: 0 }}
            barGap={4}
            barCategoryGap="18%"
          >
            <CartesianGrid
              horizontal={false}
              vertical
              stroke="#eef0f3"
              strokeDasharray="0"
            />
            <XAxis
              type="number"
              domain={[0, 'dataMax + 10']}
              ticks={AXIS_TICKS}
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 9, fill: '#94a3b8' }}
            />
            <YAxis
              type="category"
              dataKey="source"
              axisLine={false}
              tickLine={false}
              tick={{ fontSize: 10.5, fill: '#475569', fontWeight: 500 }}
              width={72}
            />
            <Bar
              dataKey="calls"
              name="Calls"
              fill="#1f6feb"
              barSize={9}
              radius={[2, 2, 2, 2]}
              cursor="pointer"
              onClick={(row: unknown) => {
                const r = row as SourceChartRow
                if (r?.source) onSelectSource(sourceToParam(r.source))
              }}
            >
              {sorted.map((entry) => (
                <Cell key={`calls-${entry.source}`} fillOpacity={rowOpacity(selectedSource, entry.source)} />
              ))}
              <LabelList
                dataKey="calls"
                position="right"
                formatter={(v: number) => String(v)}
                style={{ fill: '#1f6feb', fontSize: 9.5, fontWeight: 600 }}
              />
            </Bar>
            <Bar
              dataKey="converted"
              name="Conversions"
              fill="#7c3aed"
              barSize={9}
              radius={[2, 2, 2, 2]}
              cursor="pointer"
              onClick={(row: unknown) => {
                const r = row as SourceChartRow
                if (r?.source) onSelectSource(sourceToParam(r.source))
              }}
            >
              {sorted.map((entry) => (
                <Cell key={`conv-${entry.source}`} fillOpacity={rowOpacity(selectedSource, entry.source)} />
              ))}
              <LabelList
                dataKey="converted"
                position="right"
                formatter={(v: number) => String(v)}
                style={{ fill: '#7c3aed', fontSize: 9.5, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <table id={tableId} className="sr-only">
        <caption>Calls and conversions by source</caption>
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Calls</th>
            <th scope="col">Conversions</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row) => (
            <tr key={row.source}>
              <td>{row.source}</td>
              <td>{row.calls}</td>
              <td>{row.converted}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
