import { cn, SOURCE_INSIGHTS } from '@/lib/utils'
import type { EnquirySource, SourceMetric } from '@/types'

export function ConversionTable({ data }: { data: SourceMetric[] }) {
  if (data.length === 0) {
    return (
      <div className="bg-white rounded-xl border border-gray-100 p-10 text-center text-gray-400 text-sm">
        No enquiry data yet. Add enquiries to see your conversion stats.
      </div>
    )
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
      <div className="px-5 py-4 border-b border-gray-100">
        <h2 className="font-semibold text-gray-900">Calls vs Conversions</h2>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-100 bg-gray-50 text-gray-500 text-xs uppercase tracking-wide">
              <th className="text-left px-5 py-3 font-medium">Source</th>
              <th className="text-right px-4 py-3 font-medium">Calls</th>
              <th className="text-right px-4 py-3 font-medium">Conv.</th>
              <th className="text-right px-4 py-3 font-medium">Rate</th>
            </tr>
          </thead>
          <tbody>
            {data
              .sort((a, b) => b.conversion_rate - a.conversion_rate)
              .map((row) => (
                <tr
                  key={row.source}
                  className="border-b border-gray-50 last:border-0 hover:bg-gray-50"
                >
                  <td className="px-5 py-3">
                    <div className="font-medium text-gray-900">{row.source}</div>
                    <div className="text-xs text-gray-400 mt-0.5">
                      {SOURCE_INSIGHTS[row.source as EnquirySource] ?? '—'}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right text-gray-600">{row.calls}</td>
                  <td className="px-4 py-3 text-right text-gray-600">{row.conversions}</td>
                  <td className="px-4 py-3 text-right">
                    <span
                      className={cn(
                        'font-semibold',
                        row.conversion_rate >= 70
                          ? 'text-green-600'
                          : row.conversion_rate >= 45
                          ? 'text-yellow-600'
                          : 'text-red-500'
                      )}
                    >
                      {row.conversion_rate}%
                    </span>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
