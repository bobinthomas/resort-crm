import { D1QueryBuilder, getSessionUser } from '@/lib/supabase/d1-shim'
import { cookies } from 'next/headers'

export const createClient = (cookieStore?: any) => {
  return {
    from: (table: string) => new D1QueryBuilder(table),
    auth: {
      getUser: async () => {
        try {
          const store = cookieStore || (await cookies())
          const allCookies = store.getAll()
          const cookieHeader = allCookies.map((c: any) => `${c.name}=${c.value}`).join('; ')
          const user = await getSessionUser(cookieHeader)
          if (!user) return { data: { user: null }, error: null }
          return {
            data: {
              user: {
                id: user.id,
                email: user.email,
                user_metadata: {
                  tenant_id: user.tenant_id,
                  role: user.role,
                },
              },
            },
            error: null,
          }
        } catch {
          return { data: { user: null }, error: null }
        }
      },
    },
  }
}

export const createAdminClient = () => {
  return {
    from: (table: string) => new D1QueryBuilder(table, { bypassRLS: true }),
  }
}
