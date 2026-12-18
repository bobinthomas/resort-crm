import { D1QueryBuilder, executeD1Query, signToken } from './d1-shim'
import { getCloudflareContext } from '@opennextjs/cloudflare'

// Simple password hashing matching login
async function hashPassword(password: string, salt: string) {
  const encoder = new TextEncoder()
  const data = encoder.encode(password + salt)
  const hashBuffer = await crypto.subtle.digest('SHA-256', data)
  const hashArray = Array.from(new Uint8Array(hashBuffer))
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('')
}

/**
 * Service-role client for webhooks/cron (bypasses RLS). Never expose to the browser.
 */
export function createAdminClient() {
  let db: any = null

  // Helper to lazily load DB binding
  const getDb = () => {
    if (!db) {
      const context = getCloudflareContext()
      db = context.env.DB
    }
    return db
  }

  return {
    from: (table: string) => new D1QueryBuilder(table, { bypassRLS: true, db: getDb() }),
    auth: {
      getUser: async () => {
        // Service role has no user session
        return { data: { user: null }, error: null }
      },
      admin: {
        listUsers: async (params?: any): Promise<any> => {
          try {
            const users = await executeD1Query(getDb(), {
              table: 'users',
              method: 'select',
              selectCols: 'id, email',
              insertData: null,
              updateData: null,
              filters: [],
              orders: [],
              singleFlag: false,
              maybeSingleFlag: false
            }, true, null, null)
            return { data: { users }, error: null }
          } catch (err: any) {
            return { data: null, error: err }
          }
        },
        createUser: async ({ email, password, email_confirm }: any): Promise<any> => {
          try {
            const id = crypto.randomUUID()
            const salt = crypto.randomUUID()
            const password_hash = await hashPassword(password, salt)

            await executeD1Query(getDb(), {
              table: 'users',
              method: 'insert',
              selectCols: '*',
              insertData: { id, email, password_hash, salt },
              updateData: null,
              filters: [],
              orders: [],
              singleFlag: false,
              maybeSingleFlag: false
            }, true, null, null)

            return {
              data: {
                user: { id, email }
              },
              error: null
            }
          } catch (err: any) {
            return { data: null, error: err }
          }
        },
        deleteUser: async (userId: string): Promise<any> => {
          try {
            await executeD1Query(getDb(), {
              table: 'users',
              method: 'delete',
              selectCols: '*',
              insertData: null,
              updateData: null,
              filters: [{ col: 'id', op: 'eq', val: userId }],
              orders: [],
              singleFlag: false,
              maybeSingleFlag: false
            }, true, null, null)
            return { error: null }
          } catch (err: any) {
            return { error: err }
          }
        },
        updateUserById: async (userId: string, attrs: any): Promise<any> => {
          try {
            const updates: any = {}
            if (attrs.password) {
              const salt = crypto.randomUUID()
              updates.salt = salt
              updates.password_hash = await hashPassword(attrs.password, salt)
            }
            if (attrs.email) {
              updates.email = attrs.email
            }
            if (Object.keys(updates).length > 0) {
              await executeD1Query(getDb(), {
                table: 'users',
                method: 'update',
                selectCols: '*',
                insertData: null,
                updateData: updates,
                filters: [{ col: 'id', op: 'eq', val: userId }],
                orders: [],
                singleFlag: false,
                maybeSingleFlag: false
              }, true, null, null)
            }
            return { error: null }
          } catch (err: any) {
            return { error: err }
          }
        }
      }
    }
  }
}
