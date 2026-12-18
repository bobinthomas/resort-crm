import { getCloudflareContext } from '@opennextjs/cloudflare'

// Token secret for HMAC cookie session signing
export const SESSION_COOKIE_NAME = 'rf_session'

const JWT_SECRET = process.env.SESSION_SECRET || 'resortflow-dev-secret-change-me'

// Session Token Helper
export async function signToken(data: string, secret: string = JWT_SECRET): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(data))
  const hashArray = Array.from(new Uint8Array(signature))
  const sigStr = hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
  return `${data}.${sigStr}`
}

export async function verifyToken(token: string, secret: string = JWT_SECRET): Promise<string | null> {
  if (!token) return null
  const lastDot = token.lastIndexOf('.')
  if (lastDot === -1) return null
  const data = token.slice(0, lastDot)
  const expectedSig = await signToken(data, secret)
  if (token === expectedSig) return data
  return null
}

export async function getSessionUser(cookieHeader: string | null) {
  if (!cookieHeader) return null
  const cookies = parseCookies(cookieHeader)
  const token = cookies[SESSION_COOKIE_NAME]
  if (!token) return null
  const data = await verifyToken(token)
  if (!data) return null
  try {
    const parsed = JSON.parse(data)
    return parsed as { id: string; email: string; tenant_id: string; role: string }
  } catch {
    return null
  }
}

function parseCookies(cookieHeader: string): Record<string, string> {
  const list: Record<string, string> = {}
  cookieHeader.split(';').forEach(cookie => {
    const parts = cookie.split('=')
    if (parts.length >= 2) {
      const rawValue = parts.slice(1).join('=').trim()
      try {
        list[parts[0].trim()] = decodeURIComponent(rawValue)
      } catch {
        list[parts[0].trim()] = rawValue
      }
    }
  })
  return list
}

export interface QueryState {
  table: string
  method: 'select' | 'insert' | 'update' | 'delete'
  selectCols: string
  insertData: any
  updateData: any
  filters: Array<{ col: string; op: string; val: any }>
  orders: Array<{ col: string; ascending: boolean }>
  limitCount?: number
  singleFlag: boolean
  maybeSingleFlag: boolean
  upsertFlag?: boolean
}

/** Columns stored as 0/1 in SQLite and exposed as booleans to the app. */
const BOOLEAN_COLUMNS = [
  'reminder_48h_sent',
  'reminder_2h_sent',
  'reminder_day_before_sent',
  'reminder_day_of_sent',
  'whatsapp_opt_in',
  'email_opt_in',
  'active',
  'sheet_synced',
  'digest_enabled',
  'reminders_enabled',
  'reviews_enabled',
]

function castRow(row: any) {
  if (!row || typeof row !== 'object') return row
  for (const col of BOOLEAN_COLUMNS) {
    if (col in row) row[col] = !!row[col]
  }
  if (row.subscription_json && typeof row.subscription_json === 'string') {
    try {
      row.subscription_json = JSON.parse(row.subscription_json)
    } catch {}
  }
  if (row.payload && typeof row.payload === 'string') {
    try {
      row.payload = JSON.parse(row.payload)
    } catch {}
  }
  return row
}

export class D1QueryBuilder implements PromiseLike<{ data: any[] | any; error: any }> {
  private state: QueryState

  constructor(table: string, private options?: { bypassRLS?: boolean; db?: any }) {
    this.state = {
      table,
      method: 'select',
      selectCols: '*',
      insertData: null,
      updateData: null,
      filters: [],
      orders: [],
      singleFlag: false,
      maybeSingleFlag: false,
      upsertFlag: false,
    }
  }

  select(columns: string = '*') {
    this.state.selectCols = columns
    return this
  }

  insert(data: any) {
    this.state.method = 'insert'
    this.state.insertData = data
    return this
  }

  upsert(data: any) {
    this.state.method = 'insert'
    this.state.insertData = data
    this.state.upsertFlag = true
    return this
  }

  update(data: any) {
    this.state.method = 'update'
    this.state.updateData = data
    return this
  }

  delete() {
    this.state.method = 'delete'
    return this
  }

  eq(col: string, val: any) {
    this.state.filters.push({ col, op: 'eq', val })
    return this
  }

  neq(col: string, val: any) {
    this.state.filters.push({ col, op: 'neq', val })
    return this
  }

  gt(col: string, val: any) {
    this.state.filters.push({ col, op: 'gt', val })
    return this
  }

  gte(col: string, val: any) {
    this.state.filters.push({ col, op: 'gte', val })
    return this
  }

  lt(col: string, val: any) {
    this.state.filters.push({ col, op: 'lt', val })
    return this
  }

  lte(col: string, val: any) {
    this.state.filters.push({ col, op: 'lte', val })
    return this
  }

  in(col: string, array: any[]) {
    this.state.filters.push({ col, op: 'in', val: array })
    return this
  }

  not(col: string, op: string, val: any) {
    this.state.filters.push({ col, op: `not_${op}`, val })
    return this
  }

  or(clause: string) {
    this.state.filters.push({ col: '', op: 'or', val: clause })
    return this
  }

  order(col: string, options?: { ascending?: boolean; nullsFirst?: boolean; referencedTable?: string }) {
    this.state.orders.push({ col, ascending: options?.ascending !== false })
    return this
  }

  limit(num: number) {
    this.state.limitCount = num
    return this
  }

  single() {
    this.state.singleFlag = true
    return this
  }

  maybeSingle() {
    this.state.maybeSingleFlag = true
    return this
  }

  then<TResult1 = { data: any[] | any; error: any }, TResult2 = never>(
    onfulfilled?: ((value: { data: any[] | any; error: any }) => TResult1 | PromiseLike<TResult1>) | undefined | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected)
  }

  async execute(): Promise<{ data: any[] | any; error: any }> {
    if (typeof window !== 'undefined') {
      // Browser: Call Proxy API
      try {
        const res = await fetch('/api/d1-proxy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(this.state),
        })
        if (!res.ok) {
          const text = await res.text()
          return { data: null, error: { message: text } }
        }
        return await res.json()
      } catch (err: any) {
        return { data: null, error: { message: err.message || 'Network error' } }
      }
    } else {
      // Server: Run D1 Directly
      try {
        let db = this.options?.db
        let userTenantId: string | null = null
        let userId: string | null = null

        if (!db) {
          const context = getCloudflareContext()
          db = context.env.DB
          const { headers } = await import('next/headers')
          const h = await headers()
          const cookieHeader = h.get('cookie')
          const user = await getSessionUser(cookieHeader)
          if (user) {
            userTenantId = user.tenant_id
            userId = user.id
          }
        }

        const data = await executeD1Query(
          db,
          this.state,
          this.options?.bypassRLS || false,
          userTenantId,
          userId
        )
        return { data, error: null }
      } catch (err: any) {
        console.error('[D1 Shim Error]', err)
        return { data: null, error: { message: err.message || 'Database error' } }
      }
    }
  }
}

// Raw SQL Compiler and D1 Executor
export async function executeD1Query(
  db: any,
  state: QueryState,
  bypassRLS: boolean,
  userTenantId: string | null,
  userId: string | null
): Promise<any> {
  if (!db) {
    throw new Error('D1 database binding not found.')
  }

  const { table, method, selectCols, insertData, updateData, filters, orders, limitCount, singleFlag, maybeSingleFlag } = state

  // Apply row level security (RLS) filters unless bypassed
  const finalFilters = [...filters]
  if (!bypassRLS) {
    if (!userTenantId && table !== 'users' && table !== 'website_events') {
      throw new Error('RLS Violation: Unauthorized access.')
    }

    if (userTenantId) {
      if (table === 'tenants') {
        finalFilters.push({ col: 'id', op: 'eq', val: userTenantId })
      } else if (table === 'profiles' || table === 'tenant_settings') {
        finalFilters.push({ col: 'tenant_id', op: 'eq', val: userTenantId })
      } else if (table === 'push_subscriptions') {
        finalFilters.push({ col: 'tenant_id', op: 'eq', val: userTenantId })
        if (userId) finalFilters.push({ col: 'user_id', op: 'eq', val: userId })
      } else if (table === 'users') {
        throw new Error('RLS Violation: Cannot query users directly.')
      } else {
        // Every business table carries tenant_id.
        finalFilters.push({ col: 'tenant_id', op: 'eq', val: userTenantId })
      }
    }
  }

  const params: any[] = []
  let sql = ''

  // Normalise timestamp formats before range comparison (SQLite default
  // 'YYYY-MM-DD HH:MM:SS' vs app ISO strings).
  const rangeOperand = (col: string, val: any) =>
    typeof val === 'string' && /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}.*)?$/.test(val)
      ? { lhs: `strftime('%Y-%m-%d %H:%M:%f', \`${col}\`)`, rhs: `strftime('%Y-%m-%d %H:%M:%f', ?)` }
      : { lhs: `\`${col}\``, rhs: '?' }

  const compileWhere = () => {
    if (finalFilters.length === 0) return ''
    const clauses = finalFilters.map(f => {
      if (f.op === 'eq') {
        params.push(f.val)
        return `\`${f.col}\` = ?`
      } else if (f.op === 'neq') {
        params.push(f.val)
        return `\`${f.col}\` != ?`
      } else if (f.op === 'gt') {
        params.push(f.val)
        const { lhs, rhs } = rangeOperand(f.col, f.val)
        return `${lhs} > ${rhs}`
      } else if (f.op === 'gte') {
        params.push(f.val)
        const { lhs, rhs } = rangeOperand(f.col, f.val)
        return `${lhs} >= ${rhs}`
      } else if (f.op === 'lt') {
        params.push(f.val)
        const { lhs, rhs } = rangeOperand(f.col, f.val)
        return `${lhs} < ${rhs}`
      } else if (f.op === 'lte') {
        params.push(f.val)
        const { lhs, rhs } = rangeOperand(f.col, f.val)
        return `${lhs} <= ${rhs}`
      } else if (f.op === 'in') {
        if (!Array.isArray(f.val) || f.val.length === 0) return '1 = 0'
        f.val.forEach(v => params.push(v))
        return `\`${f.col}\` IN (${f.val.map(() => '?').join(',')})`
      } else if (f.op === 'not_is') {
        if (f.val === null) return `\`${f.col}\` IS NOT NULL`
        params.push(f.val)
        return `\`${f.col}\` IS NOT ?`
      } else if (f.op === 'not_eq') {
        params.push(f.val)
        return `\`${f.col}\` != ?`
      } else if (f.op === 'or') {
        const parts = f.val.split(',')
        const orClauses = parts.map((part: string) => {
          const dot1 = part.indexOf('.')
          const dot2 = part.indexOf('.', dot1 + 1)
          if (dot1 === -1 || dot2 === -1) return '1 = 1'
          const colName = part.substring(0, dot1)
          const opName = part.substring(dot1 + 1, dot2)
          const value = part.substring(dot2 + 1)
          if (opName === 'ilike' || opName === 'like') {
            params.push(value)
            return `\`${colName}\` LIKE ?`
          } else if (opName === 'eq') {
            params.push(value)
            return `\`${colName}\` = ?`
          }
          return '1 = 1'
        })
        return `(${orClauses.join(' OR ')})`
      }
      return '1 = 1'
    })
    return ` WHERE ${clauses.join(' AND ')}`
  }

  if (method === 'select') {
    const guestJoin = selectCols.includes('guest:guests')
    const tenantJoin = selectCols.includes('tenant:tenants') || selectCols.includes('clinic:tenants')

    let fields = selectCols
      .replace(/guest:guests\([^)]*\)/g, 'guest_id')
      .replace(/(?:tenant|clinic):tenants\([^)]*\)/g, 'tenant_id')
      .trim()
    if (fields.endsWith(',')) fields = fields.slice(0, -1)

    sql = `SELECT ${fields} FROM \`${table}\``
    sql += compileWhere()

    if (orders.length > 0) {
      const orderClauses = orders.map(o => `\`${o.col}\` ${o.ascending ? 'ASC' : 'DESC'}`)
      sql += ` ORDER BY ${orderClauses.join(', ')}`
    }

    if (limitCount !== undefined) {
      sql += ` LIMIT ${limitCount}`
    } else if (singleFlag || maybeSingleFlag) {
      sql += ` LIMIT 1`
    }

    const prepared = db.prepare(sql).bind(...params)
    const { results } = await prepared.all()

    const processed = results.map((row: any) => castRow(row))

    // Resolve joined relations
    if (processed.length > 0) {
      if (guestJoin) {
        const guestIds = Array.from(new Set(processed.map((r: any) => r.guest_id).filter(Boolean)))
        if (guestIds.length > 0) {
          const guestSql = `SELECT id, name, phone FROM guests WHERE id IN (${guestIds.map(() => '?').join(',')})`
          const { results: guests } = await db.prepare(guestSql).bind(...guestIds).all()
          const pMap = new Map(guests.map((p: any) => [p.id, { name: p.name, phone: p.phone }] as const))
          processed.forEach((row: any) => {
            row.guest = pMap.get(row.guest_id) || null
          })
        } else {
          processed.forEach((row: any) => {
            row.guest = null
          })
        }
      }

      if (tenantJoin) {
        const tenantIds = Array.from(new Set(processed.map((r: any) => r.tenant_id).filter(Boolean)))
        if (tenantIds.length > 0) {
          const tenantSql = `SELECT id, name FROM tenants WHERE id IN (${tenantIds.map(() => '?').join(',')})`
          const { results: tenants } = await db.prepare(tenantSql).bind(...tenantIds).all()
          const cMap = new Map(tenants.map((c: any) => [c.id, { name: c.name }] as const))
          processed.forEach((row: any) => {
            row.tenant = cMap.get(row.tenant_id) || null
          })
        } else {
          processed.forEach((row: any) => {
            row.tenant = null
          })
        }
      }
    }

    if (singleFlag) {
      if (processed.length === 0) throw new Error('Row not found.')
      return processed[0]
    }
    if (maybeSingleFlag) {
      return processed[0] || null
    }
    return processed
  }

  if (method === 'insert') {
    const isArray = Array.isArray(insertData)
    const rowsToInsert = isArray ? insertData : [insertData]
    const insertedRows: any[] = []

    for (const data of rowsToInsert) {
      if (data.id === undefined || data.id === null) {
        data.id = crypto.randomUUID()
      }

      const keys = Object.keys(data)
      const rowParams: any[] = []
      const placeholders = keys.map(k => {
        let val = data[k]
        if (typeof val === 'boolean') {
          val = val ? 1 : 0
        } else if (val && typeof val === 'object') {
          val = JSON.stringify(val)
        }
        rowParams.push(val)
        return '?'
      })

      let insertSql = ''
      if (state.upsertFlag) {
        const conflictCol = table === 'stay_records' ? 'enquiry_id' : 'id'
        const sets = keys
          .filter(k => k !== conflictCol)
          .map(k => `\`${k}\` = EXCLUDED.\`${k}\``)
          .join(',')
        insertSql = `INSERT INTO \`${table}\` (${keys.map(k => `\`${k}\``).join(',')}) VALUES (${placeholders.join(',')}) ON CONFLICT(\`${conflictCol}\`) DO UPDATE SET ${sets} RETURNING *`
      } else {
        insertSql = `INSERT INTO \`${table}\` (${keys.map(k => `\`${k}\``).join(',')}) VALUES (${placeholders.join(',')}) RETURNING *`
      }

      const { results } = await db.prepare(insertSql).bind(...rowParams).all()
      if (results && results[0]) {
        insertedRows.push(castRow(results[0]))
      }
    }

    return isArray ? insertedRows : insertedRows[0]
  }

  if (method === 'update') {
    const keys = Object.keys(updateData)
    const sets = keys.map(k => {
      let val = updateData[k]
      if (typeof val === 'boolean') {
        val = val ? 1 : 0
      } else if (val && typeof val === 'object') {
        val = JSON.stringify(val)
      }
      params.push(val)
      return `\`${k}\` = ?`
    })

    sql = `UPDATE \`${table}\` SET ${sets.join(',')}`
    sql += compileWhere()
    sql += ` RETURNING *`

    const { results } = await db.prepare(sql).bind(...params).all()
    const rows = (results ?? []).map(castRow)
    if (singleFlag) {
      if (rows.length === 0) throw new Error('Row not found.')
      return rows[0]
    }
    if (maybeSingleFlag) {
      return rows[0] || null
    }
    return rows
  }

  if (method === 'delete') {
    sql = `DELETE FROM \`${table}\``
    sql += compileWhere()
    sql += ` RETURNING *`

    const { results } = await db.prepare(sql).bind(...params).all()
    const rows = (results ?? []).map(castRow)
    if (singleFlag) {
      if (rows.length === 0) throw new Error('Row not found.')
      return rows[0]
    }
    if (maybeSingleFlag) {
      return rows[0] || null
    }
    return rows
  }

  throw new Error(`Unsupported method: ${method}`)
}
