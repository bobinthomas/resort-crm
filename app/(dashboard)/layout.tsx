import { Sidebar } from '@/components/layout/Sidebar'
import { MobileNav } from '@/components/layout/MobileNav'
import { DashboardToolbar } from '@/components/layout/DashboardToolbar'
import { createClient } from '@/lib/supabase/server'

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  // Scoped by the current user's own id: RLS only narrows by tenant_id, so
  // without this any profile row in the tenant could show another staff member.
  const { data: profile } = user
    ? await supabase.from('profiles').select('role, full_name, tenant_id').eq('id', user.id).single()
    : { data: null }

  const role = profile?.role ?? 'front_desk'
  const fullName = profile?.full_name ?? ''

  const { data: tenant } = profile?.tenant_id
    ? await supabase.from('tenants').select('name, logo_url, reviews_enabled').eq('id', profile.tenant_id).single()
    : { data: null }

  const tenantName = tenant?.name || 'ResortFlow'
  const tenantLogoUrl = tenant?.logo_url || null
  const reviewsEnabled = tenant?.reviews_enabled === undefined || tenant?.reviews_enabled === null ? true : !!tenant.reviews_enabled

  return (
    <div className="flex h-screen bg-bg text-ink">
      {/* Desktop sidebar */}
      <div className="hidden md:flex">
        <Sidebar role={role} fullName={fullName} clinicName={tenantName} clinicLogoUrl={tenantLogoUrl} reviewsEnabled={reviewsEnabled} />
      </div>

      {/* Main content */}
      <main className="flex-1 overflow-auto">
        {/* Mobile header */}
        <div className="md:hidden sticky top-0 z-40">
          <MobileNav role={role} fullName={fullName} clinicName={tenantName} clinicLogoUrl={tenantLogoUrl} reviewsEnabled={reviewsEnabled} />
        </div>
        <div className="px-3.5 py-4 sm:px-6 sm:py-5 md:px-7">
          <DashboardToolbar role={role} />
          {children}
        </div>
      </main>
    </div>
  )
}
