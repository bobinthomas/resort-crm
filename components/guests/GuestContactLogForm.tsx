'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { formatDistanceToNow } from 'date-fns'
import { parseDbDate } from '@/lib/utils'

export type ContactLogRow = { id: string; body: string; created_at: string }

export function GuestContactLogForm({
  guestId,
  initialLogs,
}: {
  guestId: string
  initialLogs: ContactLogRow[]
}) {
  const [logs, setLogs] = useState(initialLogs)
  const [text, setText] = useState('')
  const [loading, setLoading] = useState(false)

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const body = text.trim()
    if (!body) return
    setLoading(true)
    const supabase = createClient()
    const { data: profile } = await supabase.from('profiles').select('tenant_id').single()
    if (!profile?.tenant_id) {
      toast.error('Session error')
      setLoading(false)
      return
    }
    const { data, error } = await supabase
      .from('guest_contact_logs')
      .insert({
        guest_id: guestId,
        tenant_id: profile.tenant_id,
        body,
      })
      .select('id, body, created_at')
      .single()

    if (error) {
      toast.error(error.message || 'Could not save note')
    } else if (data) {
      setLogs((prev) => [data, ...prev])
      setText('')
      toast.success('Note added')
    }
    setLoading(false)
  }

  return (
    <div className="space-y-4">
      <form onSubmit={submit} className="space-y-2">
        <label className="block text-sm font-medium text-gray-700">Add contact note</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={3}
          placeholder="Call, WhatsApp, visit summary…"
          className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
        />
        <button
          type="submit"
          disabled={loading || !text.trim()}
          className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 disabled:opacity-50"
        >
          {loading ? 'Saving…' : 'Save note'}
        </button>
      </form>

      <div>
        <h3 className="text-sm font-medium text-gray-900 mb-2">History</h3>
        {logs.length === 0 ? (
          <p className="text-sm text-gray-400">No notes yet.</p>
        ) : (
          <ul className="space-y-3">
            {logs.map((log) => (
              <li
                key={log.id}
                className="rounded-lg border border-gray-100 bg-gray-50/80 px-3 py-2 text-sm text-gray-800"
              >
                <p className="whitespace-pre-wrap">{log.body}</p>
                <p className="text-xs text-gray-400 mt-1">
                  {formatDistanceToNow(parseDbDate(log.created_at), { addSuffix: true })}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
