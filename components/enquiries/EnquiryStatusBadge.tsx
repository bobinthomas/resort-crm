import { cn } from '@/lib/utils'
import type { EnquiryStatus } from '@/types'

const styles: Record<EnquiryStatus, string> = {
  new: 'bg-blue-50 text-blue-700',
  contacted: 'bg-amber-50 text-amber-700',
  interested: 'bg-violet-50 text-violet-700',
  follow_up: 'bg-orange-50 text-orange-700',
  converted: 'bg-green-50 text-green-700',
  lost: 'bg-red-50 text-red-600',
}

const labels: Record<EnquiryStatus, string> = {
  new: 'New',
  contacted: 'Contacted',
  interested: 'Interested',
  follow_up: 'Follow up',
  converted: 'Converted',
  lost: 'Lost',
}

export function EnquiryStatusBadge({ status }: { status: EnquiryStatus }) {
  return (
    <span
      className={cn(
        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
        styles[status]
      )}
    >
      {labels[status]}
    </span>
  )
}
