import { NextResponse } from 'next/server'

/** Public VAPID key for PushManager.subscribe (safe to expose). */
export async function GET() {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY
  if (!key) {
    return NextResponse.json({ enabled: false, publicKey: null })
  }
  return NextResponse.json({ enabled: true, publicKey: key })
}
