'use client'

import { FilePlus } from 'lucide-react'
import { AddEnquiryButton } from '@/components/enquiries/AddEnquiryButton'
import { ExcelImportEnquiries } from '@/components/import/ExcelImportEnquiries'
import { ExcelImportGuests } from '@/components/import/ExcelImportGuests'

export function EmptyState() {
  return (
    <div className="rounded-panel border border-line-2 bg-white p-12 text-center">
      <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-tint text-brand-deep">
        <FilePlus className="h-7 w-7" />
      </div>
      <h2 className="mt-6 text-xl font-semibold text-ink">No enquiries have been captured yet</h2>
      <p className="mt-2 text-sm text-ink-2">Start by adding a new enquiry or importing your existing guest list.</p>
      <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <AddEnquiryButton className="inline-flex items-center gap-2 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep transition-colors" />
        <ExcelImportEnquiries label="Import enquiries" />
        <ExcelImportGuests label="Import guests" />
      </div>
    </div>
  )
}
