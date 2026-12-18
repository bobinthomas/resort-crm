import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

type SubJson = { endpoint: string; keys: { p256dh: string; auth: string } }

export async function POST(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data: profile } = await supabase.from('profiles').select('tenant_id').single()
  if (!profile?.tenant_id) {
    return NextResponse.json({ error: 'No profile' }, { status: 403 })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const sub = body as Partial<SubJson>
  if (!sub?.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) {
    return NextResponse.json({ error: 'Invalid subscription' }, { status: 400 })
  }

  const subscription_json: SubJson = {
    endpoint: sub.endpoint,
    keys: {
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
    },
  }

  const { data: existing } = await supabase
    .from('push_subscriptions')
    .select('id, subscription_json')
    .eq('user_id', user.id)

  const existingList: any[] = existing ?? []
  const dupIds =
    existingList
      .filter((row) => {
        const j = row.subscription_json as SubJson
        return j?.endpoint === subscription_json.endpoint
      })
      .map((row) => row.id)

  if (dupIds.length > 0) {
    await supabase.from('push_subscriptions').delete().in('id', dupIds)
  }

  const { error } = await supabase.from('push_subscriptions').insert({
    user_id: user.id,
    tenant_id: profile.tenant_id,
    subscription_json,
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}

export async function DELETE(request: Request) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { searchParams } = new URL(request.url)
  const endpoint = searchParams.get('endpoint')
  if (!endpoint) {
    await supabase.from('push_subscriptions').delete().eq('user_id', user.id)
    return NextResponse.json({ ok: true })
  }

  const { data: rows } = await supabase
    .from('push_subscriptions')
    .select('id, subscription_json')
    .eq('user_id', user.id)

  const rowsList: any[] = rows ?? []
  const toDelete =
    rowsList
      .filter((row) => {
        const j = row.subscription_json as SubJson
        return j?.endpoint === endpoint
      })
      .map((r) => r.id)

  if (toDelete.length > 0) {
    await supabase.from('push_subscriptions').delete().in('id', toDelete)
  }

  return NextResponse.json({ ok: true })
}
