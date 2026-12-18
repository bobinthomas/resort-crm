export default function EnquiriesLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="h-7 w-24 rounded-lg bg-gray-100" />
        <div className="h-9 w-28 rounded-lg bg-gray-100" />
      </div>

      {/* Follow-up queue skeleton */}
      <div className="rounded-xl border border-amber-100 bg-amber-50 p-4 space-y-2">
        <div className="h-4 w-40 rounded bg-amber-100" />
        <div className="h-3 w-64 rounded bg-amber-100" />
      </div>

      {/* Table skeleton */}
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-sm">
        <div className="border-b border-gray-100 bg-gray-50 px-5 py-3 flex gap-6">
          {['Guest', 'Source', 'Priority', 'Age', 'Touches', 'Status', 'Added'].map((h) => (
            <div key={h} className="h-3 w-16 rounded bg-gray-200" />
          ))}
        </div>
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="flex items-center gap-6 border-b border-gray-50 px-5 py-4 last:border-0">
            <div className="space-y-1.5">
              <div className="h-3.5 w-28 rounded bg-gray-100" />
              <div className="h-3 w-20 rounded bg-gray-100" />
            </div>
            <div className="h-3 w-14 rounded bg-gray-100" />
            <div className="h-5 w-8 rounded-full bg-gray-100" />
            <div className="h-5 w-14 rounded-full bg-gray-100" />
            <div className="space-y-1">
              <div className="h-3 w-16 rounded bg-gray-100" />
              <div className="h-3 w-20 rounded bg-gray-100" />
            </div>
            <div className="h-5 w-20 rounded-full bg-gray-100" />
            <div className="h-3 w-16 rounded bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
