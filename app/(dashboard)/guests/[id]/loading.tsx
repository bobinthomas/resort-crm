export default function GuestDetailLoading() {
  return (
    <div className="space-y-6 animate-pulse max-w-2xl">
      {/* Back + header */}
      <div className="h-5 w-20 rounded bg-gray-100" />
      <div className="space-y-2">
        <div className="h-7 w-48 rounded-lg bg-gray-100" />
        <div className="h-4 w-32 rounded bg-gray-100" />
      </div>

      {/* Detail cards */}
      {Array.from({ length: 3 }).map((_, i) => (
        <div key={i} className="rounded-xl border border-gray-100 bg-white p-5 shadow-sm space-y-3">
          <div className="h-4 w-28 rounded bg-gray-100" />
          <div className="h-3 w-full rounded bg-gray-100" />
          <div className="h-3 w-3/4 rounded bg-gray-100" />
        </div>
      ))}
    </div>
  )
}
