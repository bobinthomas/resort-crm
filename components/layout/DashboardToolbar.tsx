'use client'

import { GlobalSearch } from '@/components/layout/GlobalSearch'
import { ExcelImportEnquiries } from '@/components/import/ExcelImportEnquiries'
import { ExcelImportGuests } from '@/components/import/ExcelImportGuests'
import type { UserRole } from '@/types'

/** Full-width search (primary focus) + secondary import actions below. */
export function DashboardToolbar({ role }: { role: UserRole }) {
  const showImports = role === 'manager' || role === 'sales' || role === 'front_desk'

  return (
    <div className="mb-4 w-full space-y-3 sm:mb-5">
      <GlobalSearch prominent />
      {showImports ? (
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 border-t border-line-2/80 pt-3">
          <ExcelImportEnquiries />
          <ExcelImportGuests />
        </div>
      ) : null}
    </div>
  )
}
