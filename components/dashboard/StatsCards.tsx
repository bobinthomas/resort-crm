import { TrendingUp, UserCheck, Calendar, AlertTriangle } from 'lucide-react'

interface StatsCardsProps {
  totalEnquiries: number
  converted: number
  conversionRate: number
  staysToday: number
  noShowsMonth: number
  staysLabel?: string
  noShowsLabel?: string
}

export function StatsCards({
  totalEnquiries,
  converted,
  conversionRate,
  staysToday,
  noShowsMonth,
  staysLabel,
  noShowsLabel,
}: StatsCardsProps) {
  const stats = [
    {
      label: 'Total Enquiries',
      value: totalEnquiries,
      icon: TrendingUp,
      color: 'text-sky-600',
      bg: 'bg-sky-50',
    },
    {
      label: 'Converted',
      value: converted,
      icon: UserCheck,
      color: 'text-green-600',
      bg: 'bg-green-50',
    },
    {
      label: 'Conversion Rate',
      value: `${conversionRate}%`,
      icon: TrendingUp,
      color: 'text-violet-600',
      bg: 'bg-violet-50',
    },
    {
      label: staysLabel ?? 'Appts',
      value: staysToday,
      icon: Calendar,
      color: 'text-blue-600',
      bg: 'bg-blue-50',
    },
    {
      label: noShowsLabel ?? 'No-Shows',
      value: noShowsMonth,
      icon: AlertTriangle,
      color: 'text-red-500',
      bg: 'bg-red-50',
    },
  ]

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
      {stats.map(({ label, value, icon: Icon, color, bg }) => (
        <div
          key={label}
          className="bg-white rounded-xl border border-gray-100 p-4 shadow-sm"
        >
          <div className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center mb-3`}>
            <Icon className={`w-4 h-4 ${color}`} />
          </div>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
          <p className="text-xs text-gray-500 mt-0.5">{label}</p>
        </div>
      ))}
    </div>
  )
}
