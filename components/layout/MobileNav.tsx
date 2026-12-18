'use client'

import { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu, X, LayoutDashboard, Activity, Calendar, Users, Settings, Plus, Star, Megaphone, Image as ImageIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AddEnquiryButton } from '@/components/enquiries/AddEnquiryButton'
import { AddStayButton } from '@/components/stays/AddStayButton'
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

export function MobileNav({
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
  const [open, setOpen] = useState(false)
  const pathname = usePathname()
  const baseNav = usesManagerNav(role) ? navManager : canUseCampaigns(role) ? navSales : navFrontDesk
  const navItems = baseNav.filter((item) => reviewsEnabled || item.href !== '/reviews')
  const reviewBadge = useReviewBadge(pathname, reviewsEnabled)

  return (
    <header className="bg-white border-b border-gray-200">
      {/* Top bar */}
      <div className="flex items-center gap-2 px-3.5 py-2.5 sm:px-4 sm:py-3">
        {clinicLogoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={clinicLogoUrl} alt={clinicName} className="h-7 w-7 shrink-0 rounded-md object-contain" />
        ) : null}
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-bold text-brand sm:text-lg truncate">{clinicName}</h1>
          {fullName ? (
            <p className="text-xs text-gray-500 truncate max-w-[160px] sm:max-w-[200px]">{fullName}</p>
          ) : null}
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-1.5 shrink-0">
          <AddEnquiryButton className="flex items-center gap-1 bg-brand text-white px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-brand-deep transition-colors">
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Enquiry</span>
          </AddEnquiryButton>
          <AddStayButton className="flex items-center gap-1 bg-white border border-gray-200 text-gray-700 px-2 py-1.5 rounded-lg text-xs font-medium hover:bg-gray-50 transition-colors">
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden xs:inline">Stay</span>
          </AddStayButton>

          <button
            onClick={() => setOpen(!open)}
            className="relative p-1.5 rounded-md text-gray-600 hover:bg-gray-100 min-h-[38px] min-w-[38px] flex items-center justify-center"
            aria-label="Toggle menu"
          >
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            {!open && reviewBadge > 0 ? (
              <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-orange-500" aria-label={`${reviewBadge} review nudges due`} />
            ) : null}
          </button>
        </div>
      </div>

      {open && (
        <div className="border-t border-gray-100 bg-white">
          <nav className="p-2 space-y-1">
            {navItems.map(({ href, label, icon: Icon }) => (
              <Link
                key={href}
                href={href}
                onClick={() => setOpen(false)}
                className={cn(
                  'flex items-center gap-3 px-3.5 py-3 rounded-lg text-sm font-medium transition-colors',
                  pathname === href
                    ? 'bg-brand-tint text-brand-deep font-semibold'
                    : 'text-gray-600 hover:bg-gray-50'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {label}
                {href === '/reviews' && reviewBadge > 0 ? (
                  <span className="ml-auto rounded-full bg-orange-500 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                    {reviewBadge}
                  </span>
                ) : null}
              </Link>
            ))}
          </nav>
          <div className="p-3 border-t border-gray-100 flex flex-col gap-2">
            <AddEnquiryButton className="flex w-full items-center justify-center gap-2 bg-brand text-white px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-brand-deep transition-colors" />
            <AddStayButton className="flex w-full items-center justify-center gap-2 bg-white border border-gray-200 text-gray-700 px-3 py-2.5 rounded-lg text-sm font-semibold hover:bg-gray-50 transition-colors" />
          </div>
        </div>
      )}
    </header>
  )
}
