import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireTenantManager } from '@/lib/api-auth'
import { runNightlyBackup } from '@/lib/nightly-backup'

export const dynamic = 'force-dynamic'

/** "Back up now" from Settings → Backups (managers). */
export async function POST() {
  const supabase = await createClient()
  const auth = await requireTenantManager(supabase)
  if (!auth.ok) return auth.response

  const run = await runNightlyBackup('manual')
  return NextResponse.json(run)
}
