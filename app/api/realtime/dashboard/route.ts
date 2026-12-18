import type { NextRequest } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { requireAuthTenant } from '@/lib/api-auth'

/**
 * SSE keep-alive stream for the dashboard. No live KPI source is wired up yet,
 * so this only holds the connection open — it must not fabricate deltas
 * (a prior version pushed a fake +1 totalEnquiries every tick).
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient()
  const auth = await requireAuthTenant(supabase)
  if (!auth.ok) return auth.response

  const encoder = new TextEncoder()

  const stream = new ReadableStream({
    start(controller) {
      const ping = () => {
        try {
          controller.enqueue(encoder.encode(`: ping\n\n`))
        } catch {
          // stream may be closed
        }
      }

      const interval = setInterval(ping, 25000)

      request.signal.addEventListener('abort', () => {
        clearInterval(interval)
        try {
          controller.close()
        } catch {
          // ignore
        }
      })
    },
  })

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  })
}
