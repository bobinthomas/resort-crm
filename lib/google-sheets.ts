/**
 * Minimal Google Sheets client for Cloudflare Workers.
 *
 * Google's `googleapis` package needs Node APIs the Worker runtime lacks, so
 * this signs the service-account login (an RS256 JWT) with WebCrypto and calls
 * the Sheets REST API directly. Setup: a Google Cloud service account with the
 * Sheets API enabled, its JSON key stored as GOOGLE_SERVICE_ACCOUNT_JSON, and
 * the spreadsheet shared with the account's client_email as an Editor.
 */

const TOKEN_URL = 'https://oauth2.googleapis.com/token'
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets'
const SCOPE = 'https://www.googleapis.com/auth/spreadsheets'

export type ServiceAccount = { client_email: string; private_key: string }

export function parseServiceAccount(json: string | undefined): ServiceAccount | null {
  if (!json) return null
  try {
    const parsed = JSON.parse(json) as Partial<ServiceAccount>
    if (!parsed.client_email || !parsed.private_key) return null
    return { client_email: parsed.client_email, private_key: parsed.private_key }
  } catch {
    return null
  }
}

function base64Url(bytes: ArrayBuffer | Uint8Array | string): string {
  const data = typeof bytes === 'string' ? new TextEncoder().encode(bytes) : new Uint8Array(bytes)
  let binary = ''
  for (const b of data) binary += String.fromCharCode(b)
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function pemToPkcs8(pem: string): ArrayBuffer {
  const body = pem
    .replace(/-----(BEGIN|END) PRIVATE KEY-----/g, '')
    .replace(/\\n/g, '')
    .replace(/\s+/g, '')
  const binary = atob(body)
  const out = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i)
  return out.buffer
}

/** Signed JWT assertion for the OAuth token exchange. Exported for tests. */
export async function signServiceAccountJwt(sa: ServiceAccount, nowSec = Math.floor(Date.now() / 1000)) {
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))
  const claims = base64Url(
    JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: nowSec, exp: nowSec + 3600 })
  )
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToPkcs8(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${header}.${claims}`))
  return `${header}.${claims}.${base64Url(signature)}`
}

async function googleError(res: Response, action: string): Promise<Error> {
  let detail = res.statusText
  try {
    const body = (await res.json()) as { error?: { message?: string } | string; error_description?: string }
    detail =
      (typeof body.error === 'object' ? body.error?.message : body.error_description ?? body.error) || detail
  } catch {
    // keep statusText
  }
  return new Error(`${action} failed (${res.status}): ${detail}`)
}

export async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: await signServiceAccountJwt(sa),
    }),
  })
  if (!res.ok) throw await googleError(res, 'Google sign-in')
  return ((await res.json()) as { access_token: string }).access_token
}

/** A1 range on a named tab; quoted so titles with spaces work. */
export function tabRange(title: string, range = 'A1'): string {
  return `'${title.replace(/'/g, "''")}'!${range}`
}

export type SheetCell = string | number

export class SheetsClient {
  constructor(
    private readonly token: string,
    private readonly spreadsheetId: string
  ) {}

  private async call(path: string, init: RequestInit, action: string) {
    const res = await fetch(`${SHEETS_API}/${encodeURIComponent(this.spreadsheetId)}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
    })
    if (!res.ok) {
      const err = await googleError(res, action)
      if (res.status === 403 || res.status === 404) {
        err.message += ' — check the sheet ID and that the sheet is shared with the service account as Editor'
      }
      throw err
    }
    return res.json()
  }

  /** Add any missing tabs; newly created ones get `headers` as a frozen first row. */
  async ensureTabs(tabs: { title: string; headers?: SheetCell[] }[]) {
    const meta = (await this.call('?fields=sheets.properties.title', { method: 'GET' }, 'Reading the sheet')) as {
      sheets?: { properties: { title: string } }[]
    }
    const existing = new Set((meta.sheets ?? []).map((s) => s.properties.title))
    const missing = tabs.filter((t) => !existing.has(t.title))
    if (missing.length === 0) return

    await this.call(
      ':batchUpdate',
      {
        method: 'POST',
        body: JSON.stringify({
          requests: missing.map((t) => ({
            addSheet: { properties: { title: t.title, gridProperties: { frozenRowCount: 1 } } },
          })),
        }),
      },
      'Adding tabs'
    )
    for (const t of missing) {
      if (t.headers) await this.append(t.title, [t.headers])
    }
  }

  async clear(title: string) {
    await this.call(`/values/${encodeURIComponent(tabRange(title, 'A:ZZ'))}:clear`, { method: 'POST', body: '{}' }, 'Clearing the sheet')
  }

  /** Write rows from A1. RAW keeps "+91…" phones and "=…" notes as plain text. */
  async write(title: string, rows: SheetCell[][]) {
    await this.call(
      `/values/${encodeURIComponent(tabRange(title))}?valueInputOption=RAW`,
      { method: 'PUT', body: JSON.stringify({ values: rows }) },
      'Writing rows'
    )
  }

  async append(title: string, rows: SheetCell[][]) {
    await this.call(
      `/values/${encodeURIComponent(tabRange(title))}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
      { method: 'POST', body: JSON.stringify({ values: rows }) },
      'Appending rows'
    )
  }
}
