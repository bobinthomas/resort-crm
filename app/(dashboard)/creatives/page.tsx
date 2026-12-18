import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { canUseCampaigns } from '@/lib/team-access'
import { CreativeLibrary } from '@/components/creatives/CreativeLibrary'

export default async function CreativesPage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase.from('profiles').select('role').eq('id', user.id).single()
  if (!canUseCampaigns(profile?.role)) redirect('/')

  return <CreativeLibrary />
}
