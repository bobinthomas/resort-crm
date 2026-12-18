/**
 * Onboard a new resort tenant.
 *
 *   node scripts/onboard-tenant.mjs --name "Backwater Retreat" \
 *        --email manager@backwater.example --password "S3cret!Pass" \
 *        [--full-name "Resort Manager"] [--phone "+91 98765 43210"] \
 *        [--whatsapp "+91 98765 43210"] [--tenant-id <uuid>] \
 *        [--remote] [--skip-db-create] [--skip-schema]
 *
 * Steps:
 *   1. Create the D1 database `resortflow` (ignored if it already exists).
 *   2. Apply d1-schema.sql to it.
 *   3. Insert the tenant, default tenant_settings, default resort tags and
 *      rooms/packages, and the initial `manager` user.
 */
import { execSync } from 'child_process'
import { writeFileSync, unlinkSync, existsSync } from 'fs'
import { tmpdir } from 'os'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import crypto from 'crypto'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')
const DB_NAME = 'resortflow'

function arg(name, fallback = '') {
  const i = process.argv.indexOf(`--${name}`)
  return i >= 0 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : fallback
}
const hasFlag = (name) => process.argv.includes(`--${name}`)
const q = (v) => (v === null || v === undefined ? 'NULL' : `'${String(v).replace(/'/g, "''")}'`)

async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(password + salt)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function run(cmd, opts = {}) {
  return execSync(cmd, { cwd: ROOT, encoding: 'utf8', stdio: opts.inherit ? 'inherit' : 'pipe' })
}

async function main() {
  const isRemote = hasFlag('remote')
  const flag = isRemote ? '--remote' : '--local'

  const name = arg('name')
  const email = arg('email')
  const password = arg('password')
  if (!name || !email || !password) {
    console.error(
      'Usage: node scripts/onboard-tenant.mjs --name "Resort Name" --email manager@resort.com --password "secret" [--full-name "Manager"] [--phone "+91 ..."] [--whatsapp "+91 ..."] [--remote] [--skip-db-create] [--skip-schema]'
    )
    process.exit(1)
  }
  if (password.length < 8) {
    console.error('Password must be at least 8 characters.')
    process.exit(1)
  }

  const tenantId = arg('tenant-id') || crypto.randomUUID()
  const userId = crypto.randomUUID()
  const salt = crypto.randomUUID()
  const passwordHash = await hashPassword(password, salt)
  const fullName = arg('full-name', 'Resort Manager')
  const phone = arg('phone')
  const whatsapp = arg('whatsapp', phone)
  const appUrl = arg('app-url', 'https://resortflow.yourname.workers.dev')

  // 1. Create the D1 database
  if (!hasFlag('skip-db-create')) {
    console.log(`Ensuring D1 database "${DB_NAME}" exists...`)
    try {
      run(`npx wrangler d1 create ${DB_NAME}`)
      console.log('  Created (update database_id in wrangler.jsonc with the printed id).')
    } catch (err) {
      const out = `${err.stdout || ''}${err.stderr || ''}`
      if (/already exists|code: 1003|7403/i.test(out)) {
        console.log('  Database already exists — continuing.')
      } else {
        console.warn('  Could not create automatically. If it is missing, run `npx wrangler d1 create resortflow`.')
        console.warn(out.trim().split('\n').slice(-3).join('\n'))
      }
    }
  }

  // 2. Apply schema
  if (!hasFlag('skip-schema')) {
    const schemaPath = join(ROOT, 'd1-schema.sql')
    if (!existsSync(schemaPath)) throw new Error('d1-schema.sql not found')
    console.log(`Applying schema (${isRemote ? 'remote' : 'local'})...`)
    run(`npx wrangler d1 execute ${DB_NAME} ${flag} --file=d1-schema.sql`, { inherit: true })
  }

  // 3. Seed tenant, settings, tags, rooms/packages, manager user
  const now = new Date().toISOString()
  const tags = [
    ['Repeat Guest', 'guest_type'],
    ['VIP', 'guest_type'],
    ['Family', 'guest_type'],
    ['Couple', 'guest_type'],
    ['Corporate', 'guest_type'],
    ['Onam', 'season'],
    ['Christmas', 'season'],
    ['Summer', 'season'],
    ['Long Weekend', 'season'],
    ['Wellness', 'experience'],
  ]
  const packages = [
    ['Deluxe Room', 'stay'],
    ['Premium Suite', 'stay'],
    ['Poolside Villa', 'stay'],
    ['Day-use Poolside Cabana', 'stay'],
    ['Ayurvedic Wellness Package', 'wellness'],
    ['Candlelight Dinner', 'dining'],
    ['Private Event Lawn', 'event'],
  ]
  const settings = [
    ['business_name', name],
    ['app_url', appUrl],
    ['whatsapp_language_code', 'en'],
    ['campaign_daily_cap', '30'],
    ['campaign_window_start', '9'],
    ['campaign_window_end', '20'],
  ]

  const statements = [
    `INSERT INTO tenants (id, name, phone, whatsapp_number, brand_color) VALUES (${q(tenantId)}, ${q(name)}, ${q(phone)}, ${q(whatsapp)}, '#0f6a5f');`,
    ...settings.map(
      ([k, v]) =>
        `INSERT INTO tenant_settings (tenant_id, key, value, updated_at) VALUES (${q(tenantId)}, ${q(k)}, ${q(v)}, ${q(now)});`
    ),
    ...tags.map(
      ([t, cat]) =>
        `INSERT INTO tags (id, tenant_id, name, category) VALUES (${q(crypto.randomUUID())}, ${q(tenantId)}, ${q(t)}, ${q(cat)});`
    ),
    ...packages.map(
      ([p, type]) =>
        `INSERT INTO rooms_packages (id, tenant_id, name, type, active) VALUES (${q(crypto.randomUUID())}, ${q(tenantId)}, ${q(p)}, ${q(type)}, 1);`
    ),
    `INSERT INTO users (id, email, password_hash, salt) VALUES (${q(userId)}, ${q(email.toLowerCase())}, ${q(passwordHash)}, ${q(salt)});`,
    `INSERT INTO profiles (id, tenant_id, role, full_name) VALUES (${q(userId)}, ${q(tenantId)}, 'manager', ${q(fullName)});`,
  ]

  const sqlFile = join(tmpdir(), `resortflow-onboard-${Date.now()}.sql`)
  writeFileSync(sqlFile, statements.join('\n') + '\n', 'utf8')
  console.log(`Seeding tenant "${name}" (${tenantId})...`)
  try {
    run(`npx wrangler d1 execute ${DB_NAME} ${flag} --file=${JSON.stringify(sqlFile)}`, { inherit: true })
  } finally {
    try {
      unlinkSync(sqlFile)
    } catch {}
  }

  console.log('\nOnboarding complete:')
  console.log(`  Tenant : ${name} (${tenantId})`)
  console.log(`  Manager: ${email} (role: manager)`)
  console.log('Next: set Worker secrets (SESSION_SECRET, CRON_SECRET, WHATSAPP_*, RESEND_API_KEY, OPENAI_API_KEY)')
  console.log('and update sender identity / template names in Settings → WhatsApp.')
}

main().catch((err) => {
  console.error('Onboarding failed:', err?.message || err)
  process.exit(1)
})
