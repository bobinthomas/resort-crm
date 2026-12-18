export default function StaysLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="h-7 w-36 rounded-lg bg-gray-100" />
        <div className="h-9 w-36 rounded-lg bg-gray-100" />
      </div>

      {/* View toggle + filters */}
      <div className="flex items-center gap-3">
        <div className="h-9 w-40 rounded-lg bg-gray-100" />
        <div className="h-9 w-32 rounded-lg bg-gray-100" />
      </div>

      {/* Stay cards */}
      <div className="space-y-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center gap-4 rounded-xl border border-gray-100 bg-white p-4 shadow-sm">
            <div className="h-10 w-10 rounded-full bg-gray-100 shrink-0" />
            <div className="flex-1 space-y-2">
              <div className="h-4 w-36 rounded bg-gray-100" />
              <div className="h-3 w-48 rounded bg-gray-100" />
            </div>
            <div className="h-6 w-20 rounded-full bg-gray-100" />
          </div>
        ))}
      </div>
    </div>
  )
}
