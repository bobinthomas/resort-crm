'use client'

import { useRef, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { ChevronDown, Plus, Upload } from 'lucide-react'
import { AddLeadButton } from './AddLeadButton'
import { ExcelImportEnquiries, type ExcelImportHandle } from '@/components/import/ExcelImportEnquiries'

export function EnquiryActionsMenu() {
  const [addOpen, setAddOpen] = useState(false)
  const importRef = useRef<ExcelImportHandle>(null)

  return (
    <>
      <DropdownMenu.Root>
        <DropdownMenu.Trigger asChild>
          <button
            type="button"
            className="flex h-11 shrink-0 items-center gap-2 rounded-[10px] bg-[#0B66C3] px-4 text-[15px] font-semibold text-white transition-colors hover:bg-[#084F97] sm:px-[18px]"
          >
            <Plus className="h-[18px] w-[18px]" strokeWidth={2.2} />
            Add enquiry
            <ChevronDown className="h-4 w-4" />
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
              Add single enquiry
            </DropdownMenu.Item>
            <DropdownMenu.Item
              className="flex cursor-pointer items-center gap-2 rounded-md px-3 py-2 text-sm text-gray-700 outline-none hover:bg-gray-50 focus:bg-gray-50"
              onSelect={() => importRef.current?.open()}
            >
              <Upload className="h-4 w-4 text-gray-500" />
              Bulk upload (Excel/CSV)
            </DropdownMenu.Item>
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>

      <AddLeadButton hideTrigger open={addOpen} onOpenChange={setAddOpen} />
      <ExcelImportEnquiries ref={importRef} hideTrigger />
    </>
  )
}
