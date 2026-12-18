export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="rounded-xl border border-gray-100 bg-white p-4 shadow-sm space-y-3">
            <div className="h-3 w-20 rounded bg-gray-100" />
            <div className="h-7 w-14 rounded bg-gray-100" />
            <div className="h-3 w-12 rounded bg-gray-100" />
          </div>
        ))}
      </div>

      {/* Charts row */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm h-56" />
        <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm h-56" />
      </div>

      {/* Pipeline */}
      <div className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm space-y-3">
        <div className="h-4 w-28 rounded bg-gray-100" />
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4">
            <div className="h-3 w-32 rounded bg-gray-100" />
            <div className="h-3 w-16 rounded bg-gray-100" />
            <div className="h-5 w-14 rounded-full bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
