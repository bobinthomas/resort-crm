'use client'

import { useRef, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, Plus, Upload } from 'lucide-react'
import { AddGuestButton } from './AddGuestButton'
import { ExcelImportGuests } from '@/components/import/ExcelImportGuests'
import type { ExcelImportHandle } from '@/components/import/ExcelImportEnquiries'

export function GuestActionsMenu() {
  const [addOpen, setAddOpen] = useState(false)
  const importRef = useRef<ExcelImportHandle>(null)

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="flex items-center gap-2 bg-brand text-white px-4 py-2 rounded-lg text-sm font-medium hover:bg-brand-deep transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Guests
            <ChevronDown className="w-4 h-4" />
          </button>
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content
            className="z-50 min-w-[220px] rounded-lg border border-gray-200 bg-white p-1 shadow-lg"
            sideOffset={6}
            align="end"
          >
            <DropdownMenu.Item
              className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-gray-700 outline-none hover:bg-gray-50 focus:bg-gray-50"
              onSelect={() => setAddOpen(true)}
            >
              <Plus className="h-4 w-4 text-gray-500" />
              Add single guest
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-gray-700 outline-none hover:bg-gray-50 focus:bg-gray-50"
              onSelect={() => importRef.current?.open()}
            >
              <Upload className="h-4 w-4 text-gray-500" />
              Bulk upload (CSV / Excel)
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <AddGuestButton hideTrigger open={addOpen} onOpenChange={setAddOpen} />
      <ExcelImportGuests ref={importRef} hideTrigger />
    </>
  )
}
