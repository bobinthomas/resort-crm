import { D1QueryBuilder } from '@/lib/supabase/d1-shim'

export const createClient = () => {
  return {
    from: (table: string) => new D1QueryBuilder(table),
    auth: {
      getUser: async () => {
        try {
          const res = await fetch('/api/d1-proxy/auth/user')
          if (!res.ok) return { data: { user: null }, error: null }
          const data = await res.json()
          return { data, error: null }
        } catch {
          return { data: { user: null }, error: null }
        }
      },
      signInWithPassword: async ({ email, password }: any) => {
        try {
          const res = await fetch('/api/d1-proxy/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email, password }),
          })
          if (!res.ok) {
            const err = await res.json()
            return { data: null, error: err }
          }
          const data = await res.json()
          return { data, error: null }
        } catch (err: any) {
          return { data: null, error: err }
        }
      },
      signOut: async () => {
        try {
          await fetch('/api/d1-proxy/auth/logout', { method: 'POST' })
        } catch {}
        return { error: null }
      },
    },
  }
}
