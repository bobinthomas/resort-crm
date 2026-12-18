import Papa from 'papaparse'
import { getCloudflareContext } from '@opennextjs/cloudflare'
import { createAdminClient } from '@/lib/supabase/admin'
import { sendEmail } from '@/lib/email'
import { SheetsClient, getAccessToken, parseServiceAccount, type SheetCell } from '@/lib/google-sheets'
import { tenantDateOf, tenantTimeOf, formatTenantDateTime } from '@/lib/date-range'
import { parseDbDate } from '@/lib/utils'
import { ENQUIRY_STATUS_LABELS, STAY_STATUS_LABELS } from '@/lib/utils'
import type { Enquiry, Guest, Stay, CampaignRecipient } from '@/types'

/**
 * Nightly backup (8 PM IST, plus "Back up now" in Settings → Backups):
 *  1. One CSV per table in R2: backups/nightly/YYYY-MM-DD/{guests,enquiries,stays,campaign_recipients}.csv
 *  2. The same rows mirrored into tabs of the Google Sheet in GOOGLE_SHEETS_BACKUP_ID.
 * Each run is recorded in backup_runs; failures email the tenant digest address.
 */

export const LOG_TAB = 'Backup log'
const LOG_HEADERS = ['Run at (IST)', 'Trigger', 'Rows', 'Result', 'Details']
export const BACKUP_PREFIX = 'backups/nightly/'
export const BACKUP_TABLES = ['guests', 'enquiries', 'stays', 'campaign_recipients'] as const
type BackupTable = (typeof BACKUP_TABLES)[number]

export type BackupTrigger = 'scheduled' | 'manual'

export type BackupRun = {
  id: string
  kind: 'nightly'
  triggered_by: BackupTrigger
  status: 'success' | 'partial' | 'failed'
  row_count: number
  file_key: string | null
  sheet_synced: boolean
  error: string | null
  ran_at: string
}

export type BackupConfig = {
  sheetId: string | null
  serviceAccountEmail: string | null
}

function envVar(name: string): string | undefined {
  const fromProcess = process.env[name]
  if (fromProcess) return fromProcess
  try {
    return (getCloudflareContext().env as unknown as Record<string, string | undefined>)[name]
  } catch {
    return undefined
  }
}

export function getBackupConfig(): BackupConfig {
  return {
    sheetId: envVar('GOOGLE_SHEETS_BACKUP_ID') || null,
    serviceAccountEmail: parseServiceAccount(envVar('GOOGLE_SERVICE_ACCOUNT_JSON'))?.client_email ?? null,
  }
}

function istStamp(ts: string | null | undefined): string {
  if (!ts) return ''
  const d = parseDbDate(ts)
  if (Number.isNaN(d.getTime())) return ''
  return `${tenantDateOf(d)} ${tenantTimeOf(d)}`
}

function csvSafeCell(v: SheetCell, freeText: boolean): SheetCell {
  return freeText && typeof v === 'string' && /^[=+\-@]/.test(v) ? `'${v}` : v
}

type TableSpec<T> = {
  tab: string
  columns: { header: string; value: (row: T) => SheetCell; freeText?: boolean }[]
}

const GUESTS_SPEC: TableSpec<Guest> = {
  tab: 'Guests',
  columns: [
    { header: 'Name', value: (g) => g.name ?? '', freeText: true },
    { header: 'Phone', value: (g) => g.phone ?? '' },
    { header: 'Email', value: (g) => g.email ?? '' },
    { header: 'Source', value: (g) => g.source ?? '' },
    { header: 'Guest type', value: (g) => g.guest_type ?? '' },
    { header: 'Preferred channel', value: (g) => g.preferred_channel ?? '' },
    { header: 'WhatsApp opt-in', value: (g) => (g.whatsapp_opt_in ? 'Yes' : 'No') },
    { header: 'Email opt-in', value: (g) => (g.email_opt_in ? 'Yes' : 'No') },
    { header: 'Unsubscribed at', value: (g) => istStamp(g.unsubscribed_at) },
    { header: 'Birthday', value: (g) => g.birthday ?? '' },
    { header: 'Anniversary', value: (g) => g.anniversary ?? '' },
    { header: 'City', value: (g) => g.city ?? '' },
    { header: 'Preferences', value: (g) => g.preferences ?? '', freeText: true },
    { header: 'Notes', value: (g) => g.notes ?? '', freeText: true },
    { header: 'Created (IST)', value: (g) => istStamp(g.created_at) },
    { header: 'Tenant ID', value: (g) => g.tenant_id },
    { header: 'Guest ID', value: (g) => g.id },
  ],
}

const ENQUIRIES_SPEC: TableSpec<Enquiry> = {
  tab: 'Enquiries',
  columns: [
    { header: 'Enquiry date (IST)', value: (e) => istStamp(e.received_at || e.created_at) },
    { header: 'Name', value: (e) => e.guest_name ?? '', freeText: true },
    { header: 'Phone', value: (e) => e.phone ?? '' },
    { header: 'Email', value: (e) => e.email ?? '' },
    { header: 'Source', value: (e) => e.source ?? '', freeText: true },
    { header: 'Room / package', value: (e) => e.room_or_package_interest ?? '', freeText: true },
    { header: 'Check in', value: (e) => e.check_in_date ?? '' },
    { header: 'Check out', value: (e) => e.check_out_date ?? '' },
    { header: 'Party size', value: (e) => e.party_size ?? '' },
    { header: 'Status', value: (e) => ENQUIRY_STATUS_LABELS[e.status] ?? e.status ?? '' },
    { header: 'Touches', value: (e) => e.touch_count ?? 0 },
    { header: 'Last contacted (IST)', value: (e) => istStamp(e.last_contacted_at) },
    { header: 'Follow-up due (IST)', value: (e) => istStamp(e.follow_up_due_at) },
    { header: 'Source campaign', value: (e) => e.source_campaign_id ?? '' },
    { header: 'Notes', value: (e) => e.notes ?? '', freeText: true },
    { header: 'Lost reason', value: (e) => e.lost_reason ?? '', freeText: true },
    { header: 'Tenant ID', value: (e) => e.tenant_id },
    { header: 'Enquiry ID', value: (e) => e.id },
  ],
}

const STAYS_SPEC: TableSpec<Stay> = {
  tab: 'Stays',
  columns: [
    { header: 'Check in', value: (s) => s.check_in_date ?? '' },
    { header: 'Check out', value: (s) => s.check_out_date ?? '' },
    { header: 'Status', value: (s) => STAY_STATUS_LABELS[s.status] ?? s.status ?? '' },
    { header: 'Room / package', value: (s) => s.room_package ?? '', freeText: true },
    { header: 'Party size', value: (s) => s.party_size ?? '' },
    { header: 'Host', value: (s) => s.host_name ?? '', freeText: true },
    { header: 'Notes', value: (s) => s.notes ?? '', freeText: true },
    { header: 'Created (IST)', value: (s) => istStamp(s.created_at) },
    { header: 'Tenant ID', value: (s) => s.tenant_id },
    { header: 'Stay ID', value: (s) => s.id },
    { header: 'Guest ID', value: (s) => s.guest_id },
  ],
}

const RECIPIENTS_SPEC: TableSpec<CampaignRecipient> = {
  tab: 'Campaign recipients',
  columns: [
    { header: 'Campaign ID', value: (r) => r.campaign_id },
    { header: 'Guest ID', value: (r) => r.guest_id },
    { header: 'Address', value: (r) => r.channel_address ?? '' },
    { header: 'Status', value: (r) => r.status ?? '' },
    { header: 'Sent (IST)', value: (r) => istStamp(r.sent_at) },
    { header: 'Delivered (IST)', value: (r) => istStamp(r.delivered_at) },
    { header: 'Opened (IST)', value: (r) => istStamp(r.opened_at) },
    { header: 'Clicked (IST)', value: (r) => istStamp(r.clicked_at) },
    { header: 'Replied (IST)', value: (r) => istStamp(r.replied_at) },
    { header: 'Error', value: (r) => r.error_reason ?? '', freeText: true },
    { header: 'Follow-up enquiry', value: (r) => r.followup_enquiry_id ?? '' },
    { header: 'Provider message ID', value: (r) => r.provider_message_id ?? '' },
    { header: 'Tenant ID', value: (r) => r.tenant_id },
    { header: 'Recipient ID', value: (r) => r.id },
  ],
}

function buildTableRows<T>(spec: TableSpec<T>, rows: T[], csvSafe: boolean): SheetCell[][] {
  const header = spec.columns.map((c) => c.header)
  const body = rows.map((row) =>
    spec.columns.map((c) => {
      const v = c.value(row)
      return csvSafe ? csvSafeCell(v, !!c.freeText) : v
    })
  )
  return [header, ...body]
}

function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

export async function runNightlyBackup(triggeredBy: BackupTrigger): Promise<BackupRun> {
  const admin = createAdminClient()
  const ranAt = new Date().toISOString()
  const errors: string[] = []
  let fileKey: string | null = null
  let sheetSynced = false
  let sheetNotConnected = false
  const counts: Record<BackupTable, number> = { guests: 0, enquiries: 0, stays: 0, campaign_recipients: 0 }

  const [guestsRes, enquiriesRes, staysRes, recipientsRes, tenantsRes] = await Promise.all([
    admin.from('guests').select('*').order('created_at', { ascending: false }),
    admin.from('enquiries').select('*').order('received_at', { ascending: false }),
    admin.from('stays').select('*').order('created_at', { ascending: false }),
    admin.from('campaign_recipients').select('*').order('queued_at', { ascending: false }),
    admin.from('tenants').select('id, name, digest_email'),
  ])

  if (guestsRes.error) errors.push(`Reading guests: ${guestsRes.error.message}`)
  if (enquiriesRes.error) errors.push(`Reading enquiries: ${enquiriesRes.error.message}`)
  if (staysRes.error) errors.push(`Reading stays: ${staysRes.error.message}`)
  if (recipientsRes.error) errors.push(`Reading campaign recipients: ${recipientsRes.error.message}`)

  const guests = (guestsRes.data ?? []) as Guest[]
  const enquiries = (enquiriesRes.data ?? []) as Enquiry[]
  const stays = (staysRes.data ?? []) as Stay[]
  const recipients = (recipientsRes.data ?? []) as CampaignRecipient[]
  counts.guests = guests.length
  counts.enquiries = enquiries.length
  counts.stays = stays.length
  counts.campaign_recipients = recipients.length
  const totalRows = guests.length + enquiries.length + stays.length + recipients.length

  const tableRows: Record<BackupTable, SheetCell[][]> = {
    guests: buildTableRows(GUESTS_SPEC, guests, true),
    enquiries: buildTableRows(ENQUIRIES_SPEC, enquiries, true),
    stays: buildTableRows(STAYS_SPEC, stays, true),
    campaign_recipients: buildTableRows(RECIPIENTS_SPEC, recipients, true),
  }

  // 1. Dated CSVs in R2
  if (!guestsRes.error && !enquiriesRes.error && !staysRes.error && !recipientsRes.error) {
    try {
      const day = tenantDateOf(ranAt)
      const prefix = `${BACKUP_PREFIX}${day}/`
      const bucket = getCloudflareContext().env.ASSETS_BUCKET
      for (const table of BACKUP_TABLES) {
        const csv = '\uFEFF' + Papa.unparse(tableRows[table])
        await bucket.put(`${prefix}${table}.csv`, csv, {
          httpMetadata: { contentType: 'text/csv; charset=utf-8' },
        })
      }
      fileKey = prefix
    } catch (e) {
      errors.push(`Saving backup files: ${errorMessage(e)}`)
    }
  }

  // 2. Google Sheet mirror
  const config = getBackupConfig()
  const serviceAccount = parseServiceAccount(envVar('GOOGLE_SERVICE_ACCOUNT_JSON'))
  const tenants = (tenantsRes.data ?? []) as { id: string; name: string; digest_email: string | null }[]
  if (!config.sheetId || !serviceAccount) {
    sheetNotConnected = true
    errors.push("Google Sheet isn't connected yet")
  } else {
    try {
      const sheets = new SheetsClient(await getAccessToken(serviceAccount), config.sheetId)
      const tabs = [
        ...BACKUP_TABLES.map((t) => ({ title: (t === 'guests' ? GUESTS_SPEC : t === 'enquiries' ? ENQUIRIES_SPEC : t === 'stays' ? STAYS_SPEC : RECIPIENTS_SPEC).tab })),
        { title: LOG_TAB, headers: LOG_HEADERS },
      ]
      await sheets.ensureTabs(tabs)
      const sheetTables: { tab: string; rows: SheetCell[][] }[] = [
        { tab: GUESTS_SPEC.tab, rows: buildTableRows(GUESTS_SPEC, guests, false) },
        { tab: ENQUIRIES_SPEC.tab, rows: buildTableRows(ENQUIRIES_SPEC, enquiries, false) },
        { tab: STAYS_SPEC.tab, rows: buildTableRows(STAYS_SPEC, stays, false) },
        { tab: RECIPIENTS_SPEC.tab, rows: buildTableRows(RECIPIENTS_SPEC, recipients, false) },
      ]
      for (const t of sheetTables) {
        await sheets.clear(t.tab)
        await sheets.write(t.tab, t.rows)
      }
      sheetSynced = true
      await sheets.append(LOG_TAB, [
        [`${tenantDateOf(ranAt)} ${tenantTimeOf(ranAt)}`, triggeredBy, totalRows, errors.length ? 'Partial' : 'OK', fileKey ?? ''],
      ])
    } catch (e) {
      errors.push(`Google Sheet: ${errorMessage(e)}`)
    }
  }

  const run: BackupRun = {
    id: crypto.randomUUID(),
    kind: 'nightly',
    triggered_by: triggeredBy,
    status: errors.length === 0 ? 'success' : fileKey || sheetSynced ? 'partial' : 'failed',
    row_count: totalRows,
    file_key: fileKey,
    sheet_synced: sheetSynced,
    error: errors.length ? errors.join(' · ') : null,
    ran_at: ranAt,
  }

  const { error: logError } = await admin.from('backup_runs').insert(run)
  if (logError) console.error('[nightly-backup] could not record run', logError)

  const realFailures = errors.filter((e) => !(sheetNotConnected && e.startsWith('Google Sheet isn')))
  if (realFailures.length) {
    console.error('[nightly-backup]', realFailures.join(' · '))
    const to = [...new Set(tenants.map((t) => t.digest_email?.trim()).filter((e): e is string => !!e))]
    if (to.length) {
      const appUrl = (envVar('NEXT_PUBLIC_APP_URL') ?? '').replace(/\/$/, '')
      await sendEmail({
        to,
        subject: run.status === 'failed' ? 'Nightly backup failed' : 'Nightly backup partly failed',
        html:
          `<p>The ${triggeredBy === 'scheduled' ? 'nightly' : 'manual'} backup at ${formatTenantDateTime(ranAt)} (IST) ` +
          `${run.status === 'failed' ? 'failed' : 'only partly completed'}.</p>` +
          `<ul>${realFailures.map((e) => `<li>${e.replace(/</g, '&lt;')}</li>`).join('')}</ul>` +
          (fileKey ? `<p>The backup files were saved (${fileKey}).</p>` : '') +
          (appUrl ? `<p><a href="${appUrl}/settings/backups">Open backup settings</a> to retry.</p>` : ''),
      })
    }
  }

  return run
}

export async function getRecentBackupRuns(limit = 10): Promise<BackupRun[]> {
  const { data, error } = await createAdminClient()
    .from('backup_runs')
    .select('*')
    .eq('kind', 'nightly')
    .order('ran_at', { ascending: false })
    .limit(limit)
  if (error) return []
  return ((data ?? []) as (Omit<BackupRun, 'sheet_synced'> & { sheet_synced: number | boolean })[]).map((r) => ({
    ...r,
    sheet_synced: !!r.sheet_synced,
  }))
}
