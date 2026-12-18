'use client'

import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { readSheet } from 'read-excel-file/browser'
import Papa from 'papaparse'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Upload } from 'lucide-react'

export type ExcelImportHandle = { open: () => void }

function rowsFromHeaderMatrix(matrix: (unknown[] | null)[]) {
  const header = (matrix[0] ?? []).map((h) => String(h ?? '').trim()).filter(Boolean)
  const rows: Record<string, unknown>[] = []
  for (const line of matrix.slice(1)) {
    if (!line) continue
    const obj: Record<string, unknown> = {}
    for (let i = 0; i < header.length; i++) obj[header[i]] = line[i] ?? ''
    if (Object.values(obj).some((v) => String(v ?? '').trim() !== '')) rows.push(obj)
  }
  return rows
}

export const ExcelImportEnquiries = forwardRef<ExcelImportHandle, { label?: string; hideTrigger?: boolean }>(
  function ExcelImportEnquiries({ label = 'Import enquiries', hideTrigger }, ref) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [busy, setBusy] = useState(false)
  const router = useRouter()

  useImperativeHandle(ref, () => ({ open: () => inputRef.current?.click() }))

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setBusy(true)
    try {
      let rows: Record<string, unknown>[] = []

      if (file.name.toLowerCase().endsWith('.csv')) {
        const text = await file.text()
        const parsed = Papa.parse<Record<string, unknown>>(text, {
          header: true,
          skipEmptyLines: true,
        })
        rows = (parsed.data ?? []).filter(Boolean)
      } else {
        const sheet = await readSheet(file)
        rows = rowsFromHeaderMatrix(sheet as unknown as unknown[][])
      }

      const res = await fetch('/api/enquiries/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      })
      const json = (await res.json()) as { error?: string; inserted?: number }
      if (!res.ok) throw new Error(json.error || 'Import failed')
      toast.success(`Imported ${json.inserted ?? 0} enquiries`)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Import failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        accept=".xlsx,.xls,.csv"
        className="hidden"
        onChange={onFile}
      />
      {!hideTrigger && (
        <button
          type="button"
          disabled={busy}
          onClick={() => inputRef.current?.click()}
          className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50"
        >
          <Upload className="w-4 h-4" />
          {busy ? 'Importing…' : label}
        </button>
      )}
    </>
  )
})
