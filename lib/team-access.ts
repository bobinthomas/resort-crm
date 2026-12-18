import type { UserRole } from '@/types'

/** Manager only: full access, team and tenant settings, reports. */
export function canManageUsers(role: UserRole | string | undefined | null): boolean {
  return role === 'manager'
}

/** Manager nav includes Insights, Team and Settings. Sales and front desk get a reduced nav. */
export function usesManagerNav(role: UserRole | string | undefined | null): boolean {
  return role === 'manager'
}

/** Manager and sales can build and send campaigns. */
export function canUseCampaigns(role: UserRole | string | undefined | null): boolean {
  return role === 'manager' || role === 'sales'
}

/** Manager, sales and front desk can work enquiries and guests. */
export function canWorkEnquiries(role: UserRole | string | undefined | null): boolean {
  return role === 'manager' || role === 'sales' || role === 'front_desk'
}
