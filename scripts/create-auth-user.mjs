/**
 * Create an extra user in an existing tenant.
 *
 *   node scripts/create-auth-user.mjs <email> <password> [full name] [role] [--tenant <tenant_id>] [--remote]
 *
 * role: manager | sales | front_desk (default sales). Tenant defaults to the first tenant.
 */
import { execSync } from 'child_process'
import { writeFileSync, unlinkSync } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import crypto from 'crypto'

const ROLES = ['manager', 'sales', 'front_desk']
const q = (v) => `'${String(v).replace(/'/g, "''")}'`

async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(password + salt)
  const buf = await crypto.subtle.digest('SHA-256', data)
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('')
}

function argValue(flag) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

async function run() {
  const positional = process.argv.slice(2).filter((a, i, arr) => !a.startsWith('--') && !(arr[i - 1] || '').startsWith('--'))
  const email = positional[0]
  const password = positional[1]
  const fullName = positional[2] || 'Staff user'
  const role = positional[3] || 'sales'
  const tenantArg = argValue('--tenant')
  const isRemote = process.argv.includes('--remote')

  if (!email || !password) {
    console.error('Usage: node scripts/create-auth-user.mjs <email> <password> [full name] [manager|sales|front_desk] [--tenant <id>] [--remote]')
    process.exit(1)
  }
  if (!ROLES.includes(role)) {
    console.error(`Invalid role "${role}". Use one of: ${ROLES.join(', ')}`)
    process.exit(1)
  }

  const flag = isRemote ? '--remote' : '--local'
  let tenantId = tenantArg
  if (!tenantId) {
    const out = execSync(`npx wrangler d1 execute resortflow ${flag} --command="SELECT id FROM tenants LIMIT 1;"`, {
      encoding: 'utf8',
    })
    const m = out.match(/│\s+([a-f0-9-]{36})\s+│/)
    if (!m) {
      console.error('No tenant found. Run `npm run onboard-tenant -- --name "..." --email ... --password ...` first.')
      process.exit(1)
    }
    tenantId = m[1]
  }

  const userId = crypto.randomUUID()
  const salt = crypto.randomUUID()
  const passwordHash = await hashPassword(password, salt)
  const sql = [
    `INSERT INTO users (id, email, password_hash, salt) VALUES (${q(userId)}, ${q(email.toLowerCase())}, ${q(passwordHash)}, ${q(salt)});`,
    `INSERT INTO profiles (id, tenant_id, role, full_name) VALUES (${q(userId)}, ${q(tenantId)}, ${q(role)}, ${q(fullName)});`,
  ].join(' ')

  const file = join(tmpdir(), `resortflow-user-${Date.now()}.sql`)
  writeFileSync(file, sql + '\n', 'utf8')
  try {
    execSync(`npx wrangler d1 execute resortflow ${flag} --file=${JSON.stringify(file)}`, { encoding: 'utf8', stdio: 'inherit' })
    console.log(`Created ${role} user ${email} in tenant ${tenantId}`)
  } finally {
    try {
      unlinkSync(file)
    } catch {}
  }
}

run().catch((err) => {
  console.error('Failed to create user:', err?.message || err)
  process.exit(1)
})
