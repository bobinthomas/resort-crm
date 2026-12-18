'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Building2, MessageCircle, Star, BedDouble, Globe, Bell, UserCog, DatabaseBackup } from 'lucide-react'

const TABS = [
  { href: '/settings/general', label: 'General & Branding', icon: Building2 },
  { href: '/settings/whatsapp', label: 'WhatsApp & Email', icon: MessageCircle },
  { href: '/settings/reviews', label: 'Reviews', icon: Star },
  { href: '/settings/rooms-packages', label: 'Rooms & Packages', icon: BedDouble },
  { href: '/settings/widget', label: 'Website Widget', icon: Globe },
  { href: '/settings/notifications', label: 'Notifications', icon: Bell },
  { href: '/settings/team', label: 'Team', icon: UserCog },
  { href: '/settings/backups', label: 'Backups', icon: DatabaseBackup },
]

export function SettingsTabs() {
  const pathname = usePathname()

  return (
    <nav className="flex flex-wrap gap-1 border-b border-line" aria-label="Settings sections">
      {TABS.map((tab) => {
        const active = pathname === tab.href || pathname?.startsWith(tab.href + '/')
        const Icon = tab.icon
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors ${
              active
                ? 'border-brand text-brand'
                : 'border-transparent text-ink-2 hover:border-line hover:text-ink'
            }`}
          >
            <Icon className="h-4 w-4" aria-hidden />
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}
