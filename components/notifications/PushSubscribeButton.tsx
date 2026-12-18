'use client'

import { useCallback, useEffect, useState } from 'react'
import { Bell, BellOff } from 'lucide-react'

function urlBase64ToUint8Array(base64String: string) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

export function PushSubscribeButton() {
  const [supported, setSupported] = useState(false)
  const [subscribed, setSubscribed] = useState(false)
  const [loading, setLoading] = useState(false)
  const [hint, setHint] = useState<string | null>(null)

  useEffect(() => {
    setSupported(
      typeof window !== 'undefined' &&
        'serviceWorker' in navigator &&
        'PushManager' in window &&
        'Notification' in window
    )
  }, [])

  const refreshSubscription = useCallback(async () => {
    if (!supported || !('serviceWorker' in navigator)) return
    const reg = await navigator.serviceWorker.ready
    const sub = await reg.pushManager.getSubscription()
    setSubscribed(!!sub)
  }, [supported])

  useEffect(() => {
    void refreshSubscription()
  }, [refreshSubscription])

  async function subscribe() {
    setHint(null)
    setLoading(true)
    try {
      const r = await fetch('/api/push/vapid-public')
      const j = (await r.json()) as { enabled?: boolean; publicKey?: string | null }
      if (!j.enabled || !j.publicKey) {
        setHint('Push is not configured (VAPID keys).')
        setLoading(false)
        return
      }

      const perm = await Notification.requestPermission()
      if (perm !== 'granted') {
        setHint('Notification permission denied.')
        setLoading(false)
        return
      }

      const reg = await navigator.serviceWorker.register('/sw-push.js', { scope: '/' })
      await reg.update()

      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(j.publicKey),
      })

      const json = sub.toJSON()
      if (!json.endpoint || !json.keys) {
        setHint('Could not create subscription.')
        setLoading(false)
        return
      }

      const res = await fetch('/api/push/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          endpoint: json.endpoint,
          keys: {
            p256dh: json.keys.p256dh,
            auth: json.keys.auth,
          },
        }),
      })

      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        setHint((err as { error?: string }).error ?? 'Subscribe failed')
        setLoading(false)
        return
      }

      setSubscribed(true)
    } catch (e) {
      setHint(String(e))
    }
    setLoading(false)
  }

  async function unsubscribe() {
    setLoading(true)
    setHint(null)
    try {
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub) {
        const endpoint = sub.endpoint
        await fetch(`/api/push/subscribe?endpoint=${encodeURIComponent(endpoint)}`, {
          method: 'DELETE',
        })
        await sub.unsubscribe()
      }
      setSubscribed(false)
    } catch (e) {
      setHint(String(e))
    }
    setLoading(false)
  }

  if (!supported) {
    return (
      <p className="px-1 text-xs text-ink-3">
        Browser push not supported here.
      </p>
    )
  }

  return (
    <div>
      <p className="px-1 text-[10px] font-bold uppercase tracking-[1.2px] text-ink-2 mb-1.5">
        Alerts
      </p>
      {subscribed ? (
        <button
          type="button"
          onClick={() => void unsubscribe()}
          disabled={loading}
          className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-line-2 disabled:opacity-50"
        >
          <BellOff className="h-3.5 w-3.5 shrink-0" />
          {loading ? '…' : 'Disable push alerts'}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void subscribe()}
          disabled={loading}
          className="flex w-full items-center gap-2 rounded-control px-2 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:bg-line-2 disabled:opacity-50"
        >
          <Bell className="h-3.5 w-3.5 shrink-0" />
          {loading ? '…' : 'Enable push (no-show alerts)'}
        </button>
      )}
      {hint ? <p className="px-1 text-[10px] text-amber mt-1">{hint}</p> : null}
    </div>
  )
}
