'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CheckCircle2, AlertTriangle, XCircle, ExternalLink } from 'lucide-react'
import { formatTenantDateTime } from '@/lib/date-range'
import type { BackupConfig, BackupRun } from '@/lib/nightly-backup'

const STATUS_STYLE: Record<BackupRun['status'], { label: string; className: string; Icon: typeof CheckCircle2 }> = {
  success: { label: 'Success', className: 'text-green', Icon: CheckCircle2 },
  partial: { label: 'Partly done', className: 'text-[#92400e]', Icon: AlertTriangle },
  failed: { label: 'Failed', className: 'text-red', Icon: XCircle },
}

function RunStatus({ status }: { status: BackupRun['status'] }) {
  const { label, className, Icon } = STATUS_STYLE[status]
  return (
    <span className={`inline-flex items-center gap-1 font-medium ${className}`}>
      <Icon className="h-3.5 w-3.5" aria-hidden />
      {label}
    </span>
  )
}

export function NightlyBackupPanel({ config, runs }: { config: BackupConfig; runs: BackupRun[] }) {
  const router = useRouter()
  const [running, setRunning] = useState(false)
  const connected = !!(config.sheetId && config.serviceAccountEmail)
  const last = runs[0]

  async function backUpNow() {
    setRunning(true)
    try {
      const res = await fetch('/api/settings/backups', { method: 'POST' })
      const run = (await res.json()) as BackupRun & { error?: string }
      if (!res.ok) throw new Error(run.error || 'Backup failed')
      if (run.status === 'success') toast.success(`Backed up ${run.row_count} rows`)
      else toast.error(run.error ?? 'Backup failed')
      router.refresh()
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Backup failed')
    } finally {
      setRunning(false)
    }
  }

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h2 className="text-sm font-semibold text-ink">Nightly backup</h2>
            <p className="mt-1 text-sm text-ink-2">
              Every day at 8:00 PM IST, guests, enquiries, stays and campaign recipients are saved as dated CSV files in
              Cloudflare storage and mirrored into your Google Sheet.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void backUpNow()}
            disabled={running}
            className="shrink-0 rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
          >
            {running ? 'Backing up…' : 'Back up now'}
          </button>
        </div>

        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">Last backup</dt>
            <dd className="mt-1 text-ink">
              {last ? (
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {formatTenantDateTime(last.ran_at)} · {last.row_count} {last.row_count === 1 ? 'row' : 'rows'} ·{' '}
                  <RunStatus status={last.status} />
                </span>
              ) : (
                'Not run yet'
              )}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">Google Sheet</dt>
            <dd className="mt-1 text-ink">
              {config.sheetId ? (
                <a
                  href={`https://docs.google.com/spreadsheets/d/${config.sheetId}/edit`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-brand hover:underline"
                >
                  Open sheet <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              ) : (
                <span className="text-ink-2">No sheet set</span>
              )}
              {!connected && <span className="ml-2 text-ink-2">· not connected yet</span>}
            </dd>
          </div>

          {config.serviceAccountEmail && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium uppercase tracking-wide text-ink-3">Sheet must be shared with</dt>
              <dd className="mt-1 break-all font-mono text-xs text-ink">{config.serviceAccountEmail}</dd>
              <p className="mt-1 text-xs text-ink-2">Share the sheet with this address as an Editor, or the backup can&apos;t write to it.</p>
            </div>
          )}
        </dl>
      </section>

      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="text-sm font-semibold text-ink">Recent runs</h2>
        {runs.length === 0 ? (
          <p className="mt-2 text-sm text-ink-2">No backups have run yet.</p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[520px] text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs uppercase tracking-wide text-ink-3">
                  <th className="py-2 pr-4 font-medium">When</th>
                  <th className="py-2 pr-4 font-medium">Trigger</th>
                  <th className="py-2 pr-4 font-medium">Rows</th>
                  <th className="py-2 pr-4 font-medium">Result</th>
                  <th className="py-2 font-medium">Details</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-b border-line-2 align-top last:border-0">
                    <td className="whitespace-nowrap py-2 pr-4 text-ink">{formatTenantDateTime(run.ran_at, { year: false })}</td>
                    <td className="py-2 pr-4 text-ink-2">{run.triggered_by === 'scheduled' ? 'Nightly' : 'Manual'}</td>
                    <td className="py-2 pr-4 text-ink">{run.row_count}</td>
                    <td className="whitespace-nowrap py-2 pr-4">
                      <RunStatus status={run.status} />
                    </td>
                    <td className="py-2 text-xs text-ink-2">{run.error ?? 'Files saved' + (run.sheet_synced ? ' and sheet updated' : '')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
