'use client'

import { useQuery } from '@tanstack/react-query'
import { DEFAULT_QUICK_REPLY_TEMPLATES, type QuickReplyTemplate } from '@/lib/settings'

/** Staff-configurable one-tap WhatsApp messages (Settings → WhatsApp Messages), with static defaults as fallback. */
export function useQuickReplyTemplates(): { templates: QuickReplyTemplate[]; clinicName: string } {
  const { data } = useQuery({
    queryKey: ['tenant-settings', 'quick-reply-templates'],
    queryFn: async () => {
      const res = await fetch('/api/settings/tenant')
      if (!res.ok) throw new Error('Failed to load settings')
      return (await res.json()) as { quick_reply_templates: QuickReplyTemplate[]; name: string }
    },
    staleTime: 5 * 60_000,
  })

  return {
    templates: data?.quick_reply_templates?.length ? data.quick_reply_templates : DEFAULT_QUICK_REPLY_TEMPLATES,
    clinicName: data?.name || 'ResortFlow',
  }
}
