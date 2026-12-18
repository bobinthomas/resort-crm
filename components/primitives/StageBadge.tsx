interface StageBadgeProps {
  stage: string
}

const stageStyles: Record<string, string> = {
  New: 'bg-brand-tint text-brand-deep',
  Contacted: 'bg-amber-tint text-[#92400e]',
  Booked: 'bg-green-tint text-[#166534]',
}

export function StageBadge({ stage }: StageBadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold ${
        stageStyles[stage] ?? 'bg-line-2 text-ink'
      }`}
    >
      {stage}
    </span>
  )
}
