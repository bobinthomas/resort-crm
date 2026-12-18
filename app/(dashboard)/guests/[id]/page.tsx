import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { GuestContactLogForm } from '@/components/guests/GuestContactLogForm'
import { ArrowLeft, MessageCircle } from 'lucide-react'
import { getWhatsAppUrl } from '@/lib/utils'

type Props = { params: Promise<{ id: string }> }

export default async function GuestDetailPage({ params }: Props) {
  const { id } = await params
  const supabase = await createClient()

  const { data: guest, error: pErr } = await supabase
    .from('guests')
    .select('*')
    .eq('id', id)
    .single()

  if (pErr || !guest) notFound()

  const { data: logs } = await supabase
    .from('guest_contact_logs')
    .select('id, body, created_at')
    .eq('guest_id', id)
    .order('created_at', { ascending: false })

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <Link
        href="/guests"
        className="inline-flex items-center gap-1 text-sm text-sky-600 hover:text-sky-700"
      >
        <ArrowLeft className="h-4 w-4" />
        Guests
      </Link>

      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{guest.name}</h1>
            <p className="text-sm text-gray-500 mt-1">{guest.phone}</p>
            <p className="text-sm text-gray-600 mt-2">
              Source: <span className="font-medium">{guest.source}</span>
            </p>
            {guest.notes ? (
              <p className="mt-3 text-sm text-gray-700 border-t border-gray-100 pt-3">
                <span className="text-gray-500">Profile notes: </span>
                {guest.notes}
              </p>
            ) : null}
          </div>
          <a
            href={getWhatsAppUrl(guest.phone, `Hi ${guest.name},`)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-lg bg-green-600 px-4 py-2 text-sm font-medium text-white hover:bg-green-700"
          >
            <MessageCircle className="h-4 w-4" />
            WhatsApp
          </a>
        </div>
      </div>

      <div className="rounded-xl border border-gray-100 bg-white p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900 mb-4">Contact history</h2>
        <GuestContactLogForm guestId={id} initialLogs={logs ?? []} />
      </div>
    </div>
  )
}
