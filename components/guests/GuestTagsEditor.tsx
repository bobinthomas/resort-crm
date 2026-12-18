'use client'

import { useEffect, useState } from 'react'
import { Tag } from 'lucide-react'
import { toast } from 'sonner'
import { parseTags } from './GuestList'

export const PRESET_GUEST_TAGS = [
  'VIP',
  'Repeat Guest',
  'Couple',
  'Family',
  'Corporate',
  'Anniversary',
  'Onam',
  'Christmas',
  'Summer',
  'Long Weekend',
]

/**
 * Guest tags (VIP, Repeat Guest, season tags…): tap a preset to toggle it, or
 * add a custom one. Saves through PATCH /api/guests/[id], which keeps the
 * tags + guest_tags tables in sync.
 */
export function GuestTagsEditor({
  guestId,
  initialTags,
  onChanged,
  title = 'Guest Tags',
}: {
  guestId: string
  initialTags: unknown
  onChanged?: (tags: string[]) => void
  title?: string
}) {
  const [tags, setTags] = useState<string[]>(parseTags(initialTags))
  const [customTag, setCustomTag] = useState('')

  useEffect(() => {
    setTags(parseTags(initialTags))
  }, [guestId, initialTags])

  async function save(next: string[], message: string) {
    const previous = tags
    setTags(next)
    const res = await fetch(`/api/guests/${guestId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tags: next }),
    })
    if (!res.ok) {
      setTags(previous)
      toast.error('Could not update tags')
      return
    }
    toast.success(message)
    onChanged?.(next)
  }

  function toggleTag(tag: string) {
    void save(tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag], 'Tags updated')
  }

  function addCustomTag() {
    const tag = customTag.trim()
    if (!tag || tags.includes(tag)) return
    setCustomTag('')
    void save([...tags, tag], `Tag "${tag}" added`)
  }

  const custom = tags.filter((t) => !PRESET_GUEST_TAGS.includes(t))

  return (
    <section className="space-y-2.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wide text-gray-400 flex items-center gap-1.5">
        <Tag className="w-3.5 h-3.5 text-purple-500" />
        {title}
      </h3>

      <div className="flex flex-wrap items-center gap-1.5">
        {[...PRESET_GUEST_TAGS, ...custom].map((t) => {
          const active = tags.includes(t)
          return (
            <button
              key={t}
              type="button"
              onClick={() => toggleTag(t)}
              className={`rounded-full px-2.5 py-1 text-xs font-semibold transition-all ${
                active
                  ? 'bg-purple-600 text-white shadow-xs'
                  : 'bg-gray-100 text-gray-600 hover:bg-purple-50 hover:text-purple-700'
              }`}
            >
              {active ? `✓ ${t}` : `+ ${t}`}
            </button>
          )
        })}
      </div>

      <div className="flex items-center gap-2 pt-1">
        <input
          type="text"
          placeholder="Add custom tag…"
          value={customTag}
          onChange={(e) => setCustomTag(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              addCustomTag()
            }
          }}
          className="rounded-lg border border-gray-200 px-2.5 py-1 text-xs text-gray-800 focus:ring-2 focus:ring-purple-500"
        />
        <button
          type="button"
          onClick={addCustomTag}
          className="rounded-lg bg-purple-600 px-3 py-1 text-xs font-semibold text-white hover:bg-purple-700"
        >
          Add Tag
        </button>
      </div>
    </section>
  )
}
