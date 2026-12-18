'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Pencil, Trash2, UserPlus, X } from 'lucide-react'
import { useFrozenSort } from '@/hooks/useFrozenSort'
import { usePagination } from '@/hooks/usePagination'
import { SortableTh } from '@/components/data-table/SortableTh'
import { TablePaginationFooter } from '@/components/data-table/TablePaginationFooter'
import type { TenantTeamMember } from '@/lib/team-members'
import type { UserRole } from '@/types'

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: 'front_desk', label: 'Front desk (arrivals, enquiries, guest notes, reviews)' },
  { value: 'sales', label: 'Sales (enquiries, guests, campaigns)' },
  { value: 'manager', label: 'Manager (full access + campaigns + team + reports)' },
]

function roleLabel(role: UserRole) {
  return ROLE_OPTIONS.find((o) => o.value === role)?.label ?? role
}

type SortKey = 'full_name' | 'email' | 'role'

const COLUMNS: { key: SortKey; label: string }[] = [
  { key: 'full_name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'role', label: 'Role' },
]

function sortValue(member: TenantTeamMember, key: SortKey): string {
  switch (key) {
    case 'full_name':
      return member.full_name.toLowerCase()
    case 'email':
      return member.email.toLowerCase()
    case 'role':
      return roleLabel(member.role)
  }
}

export function TeamPanel({
  initialMembers,
  currentUserId,
}: {
  initialMembers: TenantTeamMember[]
  currentUserId: string
}) {
  const router = useRouter()
  const [members, setMembers] = useState(initialMembers)

  useEffect(() => {
    setMembers(initialMembers)
  }, [initialMembers])
  const [adding, setAdding] = useState(false)
  const [editMember, setEditMember] = useState<TenantTeamMember | null>(null)
  const [roleFilter, setRoleFilter] = useState<UserRole | 'all'>('all')

  const filteredMembers = useMemo(
    () => members.filter((m) => roleFilter === 'all' || m.role === roleFilter),
    [members, roleFilter]
  )
  const { sorted, sortKey, sortDir, toggleSort } = useFrozenSort<TenantTeamMember, SortKey>({
    items: filteredMembers,
    getId: (m) => m.id,
    sortValue,
    initialSortKey: 'full_name',
    ascKeys: ['full_name', 'email', 'role'],
  })
  const { paged, page, pageCount, pageSize, pageStart, setPage, setPageSize } = usePagination(sorted)

  function handleSort(key: SortKey) {
    toggleSort(key)
    setPage(1)
  }

  function updateRoleFilter(value: string) {
    setRoleFilter(value as UserRole | 'all')
    setPage(1)
  }

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [newUserRole, setNewUserRole] = useState<UserRole>('front_desk')

  async function refresh() {
    router.refresh()
  }

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault()
    setAdding(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          password,
          full_name: fullName,
          role: newUserRole,
        }),
      })
      const j = (await res.json().catch(() => ({}))) as { error?: unknown; id?: string }
      if (!res.ok) {
        const msg =
          typeof j.error === 'string'
            ? j.error
            : j.error && typeof j.error === 'object'
              ? JSON.stringify(j.error)
              : 'Could not create user'
        toast.error(msg)
        return
      }
      toast.success('User created — they can sign in with this email and password.')
      setEmail('')
      setPassword('')
      setFullName('')
      setNewUserRole('front_desk')
      await refresh()
    } finally {
      setAdding(false)
    }
  }

  async function handleSaveEdit(e: React.FormEvent) {
    e.preventDefault()
    if (!editMember) return
    const form = e.target as HTMLFormElement
    const fd = new FormData(form)
    const name = (fd.get('full_name') as string)?.trim()
    const role = fd.get('role') as UserRole
    const newPw = (fd.get('newPassword') as string)?.trim()

    const body: Record<string, unknown> = {}
    if (name && name !== editMember.full_name) body.full_name = name
    if (role && role !== editMember.role) body.role = role
    if (newPw) body.newPassword = newPw

    if (Object.keys(body).length === 0) {
      setEditMember(null)
      return
    }

    const res = await fetch(`/api/admin/users/${editMember.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    const j = (await res.json().catch(() => ({}))) as { error?: string }
    if (!res.ok) {
      toast.error(j.error || 'Update failed')
      return
    }
    toast.success('Saved')
    setEditMember(null)
    await refresh()
  }

  async function handleDelete(m: TenantTeamMember) {
    if (!confirm(`Remove access for ${m.full_name} (${m.email})? They will not be able to sign in.`)) return
    const res = await fetch(`/api/admin/users/${m.id}`, { method: 'DELETE' })
    if (!res.ok) {
      const j = (await res.json().catch(() => ({}))) as { error?: string }
      toast.error(j.error || 'Could not remove user')
      return
    }
    toast.success('User removed')
    await refresh()
  }

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-line bg-white p-5 shadow-sm">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <UserPlus className="h-4 w-4" aria-hidden />
          Add team member
        </h2>
        <form onSubmit={(ev) => void handleAdd(ev)} className="mt-4 grid gap-3 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label htmlFor="team-email" className="block text-xs font-medium text-ink-2">
              Email (sign-in username)
            </label>
            <input
              id="team-email"
              type="email"
              autoComplete="off"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="frontdesk@yourresort.com"
            />
          </div>
          <div>
            <label htmlFor="team-pass" className="block text-xs font-medium text-ink-2">
              Initial password
            </label>
            <input
              id="team-pass"
              type="password"
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="Min. 8 characters"
              minLength={8}
            />
          </div>
          <div>
            <label htmlFor="team-name" className="block text-xs font-medium text-ink-2">
              Display name
            </label>
            <input
              id="team-name"
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
              placeholder="Priya Nair"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="team-role" className="block text-xs font-medium text-ink-2">
              Role
            </label>
            <select
              id="team-role"
              value={newUserRole}
              onChange={(e) => setNewUserRole(e.target.value as UserRole)}
              className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
            >
              {ROLE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <button
              type="submit"
              disabled={adding}
              className="rounded-control bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-deep disabled:opacity-50"
            >
              {adding ? 'Creating…' : 'Create user'}
            </button>
          </div>
        </form>
      </section>

      <section className="rounded-xl border border-line bg-white shadow-sm">
        <div className="flex flex-wrap items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="text-sm font-semibold text-ink">People in your property</h2>
          <select
            value={roleFilter}
            onChange={(e) => updateRoleFilter(e.target.value)}
            aria-label="Filter by role"
            className="ml-2 rounded-control border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-2 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            <option value="all">All roles</option>
            {ROLE_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {roleFilter !== 'all' && (
            <button
              type="button"
              onClick={() => updateRoleFilter('all')}
              className="inline-flex items-center gap-1 rounded-control border border-line bg-white px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-line-2"
            >
              <X className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
          <span className="ml-auto text-xs text-ink-3">
            {sorted.length} of {members.length}
          </span>
        </div>
        {sorted.length === 0 ? (
          <div className="p-8 text-center text-sm text-ink-3">
            No team members match this filter.{' '}
            <button type="button" onClick={() => updateRoleFilter('all')} className="text-brand hover:underline">
              Clear filter
            </button>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-line bg-line-2/50 text-left text-xs font-medium uppercase tracking-wide text-ink-2">
                    {COLUMNS.map((col) => (
                      <SortableTh
                        key={col.key}
                        active={sortKey === col.key}
                        dir={sortDir}
                        onClick={() => handleSort(col.key)}
                        className="px-5 py-2 text-left"
                      >
                        {col.label}
                      </SortableTh>
                    ))}
                    <th className="px-5 py-2 w-28" />
                  </tr>
                </thead>
                <tbody>
                  {paged.map((m) => (
                    <tr key={m.id} className="border-b border-line last:border-0">
                      <td className="px-5 py-3 font-medium text-ink">{m.full_name}</td>
                      <td className="px-5 py-3 text-ink-2">{m.email}</td>
                      <td className="px-5 py-3 text-ink-2">{roleLabel(m.role)}</td>
                      <td className="px-5 py-3">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEditMember(m)}
                            className="rounded-md p-1.5 text-brand hover:bg-brand-tint"
                            title="Edit"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(m)}
                            disabled={m.id === currentUserId}
                            className="rounded-md p-1.5 text-red-600 hover:bg-red-50 disabled:opacity-30 disabled:hover:bg-transparent"
                            title={m.id === currentUserId ? 'Cannot remove yourself' : 'Remove access'}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <TablePaginationFooter
              totalCount={sorted.length}
              pageStart={pageStart}
              pageSize={pageSize}
              page={page}
              pageCount={pageCount}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          </>
        )}
      </section>

      {editMember ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-ink">Edit member</h3>
              <button type="button" onClick={() => setEditMember(null)} className="text-ink-3 hover:text-ink">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-ink-2">{editMember.email}</p>
            <form onSubmit={(ev) => void handleSaveEdit(ev)} className="space-y-3">
              <div>
                <label htmlFor="edit-name" className="block text-xs font-medium text-ink-2">
                  Display name
                </label>
                <input
                  id="edit-name"
                  name="full_name"
                  defaultValue={editMember.full_name}
                  required
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                />
              </div>
              <div>
                <label htmlFor="edit-role" className="block text-xs font-medium text-ink-2">
                  Role
                </label>
                <select
                  id="edit-role"
                  name="role"
                  defaultValue={editMember.role}
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                >
                  {ROLE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="edit-pw" className="block text-xs font-medium text-ink-2">
                  New password (optional)
                </label>
                <input
                  id="edit-pw"
                  name="newPassword"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  className="mt-1 w-full rounded-control border border-line px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand"
                  placeholder="Leave blank to keep current"
                />
              </div>
              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditMember(null)}
                  className="flex-1 rounded-control border border-line py-2 text-sm font-medium text-ink hover:bg-line-2"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-control bg-brand py-2 text-sm font-semibold text-white hover:bg-brand-deep"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}
