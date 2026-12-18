import { getBackupConfig, getRecentBackupRuns } from '@/lib/nightly-backup'
import { NightlyBackupPanel } from '@/components/settings/NightlyBackupPanel'

export const dynamic = 'force-dynamic'

// Access is limited to managers by the Settings layout.
export default async function BackupsSettingsPage() {
  const runs = await getRecentBackupRuns(10)
  return <NightlyBackupPanel config={getBackupConfig()} runs={runs} />
}
