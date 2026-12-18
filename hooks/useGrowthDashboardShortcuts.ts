'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'

export function useGrowthDashboardShortcuts() {
  const router = useRouter()
  const lastRef = useRef<{ key: string; time: number }>({ key: '', time: 0 })

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        return
      }

      const now = Date.now()
      const prev = lastRef.current
      const combo = now - prev.time < 850

      if (combo && prev.key === 'g') {
        if (e.key === 'd') router.push('/')
        if (e.key === 'a') router.push('/stays')
        if (e.key === 'i') router.push('/analytics/stays')
        if (e.key === 'p') router.push('/guests')
        if (e.key === 'l') router.push('/enquiries')
      }

      if (combo && prev.key === 'n' && e.key.toLowerCase() === 'l') {
        document.querySelector<HTMLButtonElement>('[data-shortcut="new-enquiry"]')?.click()
      }

      lastRef.current = { key: e.key, time: now }
    }

    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [router])
}
