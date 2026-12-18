import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const bodySchema = z.object({
  enquiryId: z.string().uuid().optional(),
  leadId: z.string().uuid().optional(),
})

const responseSchema = z.object({ drafts: z.array(z.string()).length(3) })

/**
 * Staff-in-the-loop: suggests short WhatsApp messages; never sends automatically.
 * Requires OPENAI_API_KEY. Model comes from OPENAI_MODEL (default gpt-4o-mini).
 */
export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY
  if (!key?.trim()) {
    return NextResponse.json({ error: 'AI suggestions are not configured (OPENAI_API_KEY).' }, { status: 503 })
  }

  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  let json: unknown
  try {
    json = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const parsed = bodySchema.safeParse(json)
  const enquiryId = parsed.success ? parsed.data.enquiryId || parsed.data.leadId : undefined
  if (!enquiryId) {
    return NextResponse.json({ error: 'enquiryId required' }, { status: 400 })
  }

  const { data: enquiry, error } = await supabase
    .from('enquiries')
    .select('id, guest_name, phone, source, status, notes, room_or_package_interest, check_in_date, check_out_date, party_size')
    .eq('id', enquiryId)
    .eq('tenant_id', auth.tenantId)
    .single()

  if (error || !enquiry) {
    return NextResponse.json({ error: 'Enquiry not found' }, { status: 404 })
  }

  const userContent = [
    `Guest name: ${enquiry.guest_name}`,
    `Source: ${enquiry.source}`,
    `Status: ${enquiry.status}`,
    enquiry.room_or_package_interest ? `Interest: ${enquiry.room_or_package_interest}` : '',
    enquiry.check_in_date ? `Check-in: ${enquiry.check_in_date}` : '',
    enquiry.check_out_date ? `Check-out: ${enquiry.check_out_date}` : '',
    enquiry.party_size ? `Party size: ${enquiry.party_size}` : '',
    enquiry.notes ? `Notes: ${enquiry.notes}` : '',
  ]
    .filter(Boolean)
    .join('\n')

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      temperature: 0.65,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content: `You help resort sales staff write short WhatsApp follow-up messages in English.
Rules: warm, professional, helpful; no invented prices, availability or guarantees; invite the guest to reply or confirm dates.
Return ONLY valid JSON: {"drafts":["...","...","..."]} with exactly 3 strings, each under 320 characters.`,
        },
        { role: 'user', content: userContent },
      ],
    }),
  })

  if (!res.ok) {
    const t = await res.text()
    console.error('[ai/whatsapp-suggestions]', res.status, t)
    return NextResponse.json({ error: 'Suggestion service failed' }, { status: 502 })
  }

  const completion = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>
  }
  const raw = completion.choices?.[0]?.message?.content
  if (!raw) {
    return NextResponse.json({ error: 'Empty model response' }, { status: 502 })
  }

  let drafts: string[]
  try {
    const obj = JSON.parse(raw) as unknown
    const out = responseSchema.safeParse(obj)
    if (!out.success) {
      return NextResponse.json({ error: 'Invalid model output' }, { status: 502 })
    }
    drafts = out.data.drafts
  } catch {
    return NextResponse.json({ error: 'Invalid model JSON' }, { status: 502 })
  }

  return NextResponse.json({ drafts })
}
