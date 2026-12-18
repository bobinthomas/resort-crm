'use client'

import { useRouter, useSearchParams, usePathname } from 'next/navigation'
import { useMemo } from 'react'

export const SOURCE_OPTIONS = {
  all: 'All sources',
  instagram: 'Instagram',
  google: 'Google',
  referral: 'Referral',
  tiktok: 'TikTok',
  walkin: 'Walk-in',
  website: 'Website',
} as const

export type SourceKey = keyof typeof SOURCE_OPTIONS

export function useSourceFilter() {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()

  const source = useMemo((): SourceKey => {
    const param = searchParams.get('source')
    return param && param in SOURCE_OPTIONS ? (param as SourceKey) : 'all'
  }, [searchParams])

  const label = SOURCE_OPTIONS[source]

  const setSource = (next: string) => {
    const params = new URLSearchParams(searchParams.toString())
    const normalized = next in SOURCE_OPTIONS ? (next as SourceKey) : 'all'
    if (normalized === 'all') {
      params.delete('source')
    } else {
      params.set('source', normalized)
    }
    const qs = params.toString()
    router.push(qs ? `${pathname}?${qs}` : pathname)
  }

  return { source, label, setSource, options: SOURCE_OPTIONS }
}
