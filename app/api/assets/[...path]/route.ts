import { NextResponse } from 'next/server'
import { getCloudflareContext } from '@opennextjs/cloudflare'

const PUBLIC_PREFIXES = ['logos/', 'creatives/']

export async function GET(_request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params
  const key = path.join('/')

  // Public route: the bucket also holds private backups. Only serve public folders.
  if (!PUBLIC_PREFIXES.some((prefix) => key.startsWith(prefix)) || key.includes('..')) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  const { env } = getCloudflareContext()
  const object = await env.ASSETS_BUCKET.get(key)

  if (!object) {
    return NextResponse.json({ error: 'Not found' }, { status: 404 })
  }

  return new Response(object.body, {
    headers: {
      'Content-Type': object.httpMetadata?.contentType || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      ETag: object.httpEtag,
    },
  })
}
