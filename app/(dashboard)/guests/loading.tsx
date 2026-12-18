export default function GuestsLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="h-7 w-24 rounded-lg bg-gray-100" />
        <div className="h-9 w-32 rounded-lg bg-gray-100" />
      </div>

      {/* Search bar */}
      <div className="h-10 w-full max-w-xs rounded-lg bg-gray-100" />

      {/* Guest list */}
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-100 bg-gray-50 px-5 py-3 flex gap-6">
          {['Name', 'Phone', 'Source', 'Added'].map((h) => (
            <div key={h} className="h-3 w-16 rounded bg-gray-200" />
          ))}
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-gray-50 px-5 py-4 last:border-0">
            <div className="space-y-1.5">
              <div className="h-3.5 w-32 rounded bg-gray-100" />
              <div className="h-3 w-20 rounded bg-gray-100" />
            </div>
            <div className="h-3 w-24 rounded bg-gray-100" />
            <div className="h-5 w-16 rounded-full bg-gray-100" />
            <div className="h-3 w-16 rounded bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
