'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import {
  LayoutDashboard,
  Activity,
  Calendar,
  Users,
  LogOut,
  ChevronDown,
  Plus,
  Settings,
  Star,
  Megaphone,
  Image as ImageIcon,
} from 'lucide-react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import { createClient } from '@/lib/supabase/client'
import { cn } from '@/lib/utils'
import { AddEnquiryButton } from '@/components/enquiries/AddEnquiryButton'
import { AddStayButton } from '@/components/stays/AddStayButton'
import { PushSubscribeButton } from '@/components/notifications/PushSubscribeButton'
import type { UserRole } from '@/types'
import { canUseCampaigns, usesManagerNav } from '@/lib/team-access'
import { useReviewBadge } from '@/hooks/useReviewRequests'

const navManager = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/enquiries', label: 'Enquiries', icon: Activity },
  { href: '/stays', label: 'Stays', icon: Calendar },
  { href: '/guests', label: 'Guests', icon: Users },
  { href: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { href: '/creatives', label: 'Creative Library', icon: ImageIcon },
  { href: '/reviews', label: 'Reviews', icon: Star },
  { href: '/settings', label: 'Settings', icon: Settings },
]

const navSales = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/enquiries', label: 'Enquiries', icon: Activity },
  { href: '/guests', label: 'Guests', icon: Users },
  { href: '/campaigns', label: 'Campaigns', icon: Megaphone },
  { href: '/creatives', label: 'Creative Library', icon: ImageIcon },
  { href: '/stays', label: 'Stays', icon: Calendar },
  { href: '/reviews', label: 'Reviews', icon: Star },
]

const navFrontDesk = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/enquiries', label: 'Enquiries', icon: Activity },
  { href: '/stays', label: 'Stays', icon: Calendar },
  { href: '/guests', label: 'Guests', icon: Users },
  { href: '/reviews', label: 'Reviews', icon: Star },
]

function roleLabel(role: UserRole) {
  if (role === 'manager') return 'Manager'
  if (role === 'sales') return 'Sales'
  return 'Front desk'
}

export function Sidebar({
  role,
  fullName,
  clinicName = 'ResortFlow',
  clinicLogoUrl = null,
  reviewsEnabled = true,
}: {
  role: UserRole
  fullName: string
  clinicName?: string
  clinicLogoUrl?: string | null
  reviewsEnabled?: boolean
}) {
  const pathname = usePathname()
  const router = useRouter()
  const baseNav = usesManagerNav(role) ? navManager : canUseCampaigns(role) ? navSales : navFrontDesk
  const navItems = baseNav.filter((item) => reviewsEnabled || item.href !== '/reviews')
  const reviewBadge = useReviewBadge(pathname, reviewsEnabled)

  async function handleSignOut() {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push('/login')
  }

  return (
    <aside className="flex h-screen w-[240px] shrink-0 flex-col border-r border-line-2 bg-white">
      <div className="border-b border-line-2 px-5 py-5">
        <div className="flex items-center gap-3">
          {clinicLogoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={clinicLogoUrl} alt={clinicName} className="h-7 w-7 shrink-0 rounded-[11px] object-contain" />
          ) : (
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[11px] text-sm font-semibold text-white shadow-sm"
              style={{ background: 'linear-gradient(135deg, #0f6a5f, #1f8f7a)' }}
              aria-hidden
            >
              {clinicName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <span className="truncate text-lg font-semibold leading-none text-ink">{clinicName}</span>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-3" aria-label="Primary">
        {navItems.map(({ href, label, icon: Icon }) => (
          <Link
            key={href}
            href={href}
            className={cn(
              'flex items-center gap-3 rounded-[7px] px-2 py-2 text-[13px] font-medium transition-colors',
              pathname === href
                ? 'bg-brand-tint font-semibold text-brand-deep'
                : 'text-ink-2 hover:bg-line-2 hover:text-ink'
            )}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {label}
            {href === '/reviews' && reviewBadge > 0 ? (
              <span
                className="ml-auto rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
                title={`${reviewBadge} due a review nudge`}
              >
                {reviewBadge}
              </span>
            ) : null}
          </Link>
        ))}
      </nav>

      <div className="space-y-2 border-t border-line-2 px-3 py-3">
        <p className="px-1 text-[10px] font-bold uppercase tracking-[1.2px] text-ink-2">Quick add</p>
        <AddEnquiryButton className="flex w-full items-center justify-center gap-2 rounded-control bg-brand px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-deep">
          <Plus className="h-4 w-4 shrink-0" aria-hidden />
          Add Enquiry
        </AddEnquiryButton>
        <AddStayButton className="flex w-full items-center justify-center gap-2 rounded-control border border-line bg-white px-3 py-2 text-sm font-semibold text-ink transition-colors hover:bg-line-2" />
      </div>

      <div className="border-t border-line-2 px-3 py-3">
        <PushSubscribeButton />
      </div>

      <div className="mt-auto border-t border-line-2 px-3 py-4">
        <DropdownMenu.Root>
          <DropdownMenu.Trigger asChild>
            <button
              type="button"
              className="flex w-full items-center gap-3 rounded-control px-1 py-1 text-left outline-none transition-colors hover:bg-line-2 focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 focus-visible:ring-offset-white"
              aria-label="Open account menu"
            >
              <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-tint text-xs font-semibold text-brand-deep">
                {fullName ? fullName.slice(0, 2).toUpperCase() : 'RF'}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-ink" title={fullName}>
                  {fullName || 'Staff'}
                </p>
                <p className="text-xs text-ink-2">Account · {roleLabel(role)}</p>
              </div>
              <ChevronDown className="h-4 w-4 shrink-0 text-ink-3" aria-hidden />
            </button>
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content
              className="z-50 min-w-[200px] rounded-control border border-line bg-white p-1 shadow-lg"
              sideOffset={6}
              align="start"
            >
              <DropdownMenu.Item
                className="flex cursor-pointer items-center gap-2 rounded-[6px] px-3 py-2 text-sm text-ink outline-none hover:bg-line-2 focus:bg-line-2"
                onSelect={(e) => {
                  e.preventDefault()
                  void handleSignOut()
                }}
              >
                <LogOut className="h-4 w-4 text-ink-2" aria-hidden />
                Log out
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      </div>
    </aside>
  )
}
