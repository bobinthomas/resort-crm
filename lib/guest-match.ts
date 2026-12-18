import { normalizeIndianPhone } from '@/lib/utils'

/**
 * Finding an existing guest for a enquiry, without creating duplicates and
 * without merging two people.
 *
 * Stored numbers come in several shapes: "+919876543210" (enquiry forms),
 * "9876543210" (WhatsApp enquiries) and "98765 43210" (typed into Add Guest or
 * imported before writes were normalised). Matching compares the last ten
 * digits, so all of those are the same number.
 *
 * Family members often share one number, so a phone match alone isn't
 * enough: a candidate is reused only when the name matches too. Attaching a
 * child's visit to a parent's record is worse than a duplicate.
 */

/** Last ten digits of a phone, or '' when there aren't ten. */
export function phoneKey(phone: string | null | undefined): string {
  const digits = String(phone ?? '').replace(/\D/g, '')
  return digits.length >= 10 ? digits.slice(-10) : ''
}

/** Canonical "+91XXXXXXXXXX" for storage; '' stays ''. Short or odd input is kept as typed (trimmed). */
export function normalizePhoneForStorage(phone: string | null | undefined): string {
  const raw = String(phone ?? '').trim()
  if (!raw) return ''
  return raw.replace(/\D/g, '').length >= 10 ? normalizeIndianPhone(raw) : raw
}

/**
 * Names intake fills in when the person gave none: "Website Enquiry"
 * (app/api/enquiries, app/api/public/enquiry), "WhatsApp 9876543210" / "WhatsApp contact"
 * (lib/whatsapp-inbound). They say nothing about who the person is, so for
 * matching they count as no name.
 */
export const PLACEHOLDER_NAME_RE = /^(website enquiry|whatsapp contact|whatsapp \+?[\d\s-]+|unnamed)$/i

function nameKey(name: string | null | undefined): string {
  const key = String(name ?? '').trim().toLowerCase().replace(/\s+/g, ' ')
  return PLACEHOLDER_NAME_RE.test(key) ? '' : key
}

export type GuestCandidate = { id: string; name: string | null; phone: string | null; created_at?: string | null }

/**
 * Pick which existing guest (if any) a person is. Pure, so it can be tested.
 * - Only guests with the same last-ten-digit number are candidates.
 * - With a name: reuse a candidate whose name matches; the oldest if several
 *   (existing duplicates), so history builds up on the original record.
 * - Without a name: reuse only when exactly one guest has the number.
 */
export function chooseGuestMatch(
  candidates: GuestCandidate[],
  phone: string | null | undefined,
  name: string | null | undefined
): GuestCandidate | null {
  const key = phoneKey(phone)
  if (!key) return null
  const samePhone = candidates.filter((c) => phoneKey(c.phone) === key)
  if (samePhone.length === 0) return null

  const wanted = nameKey(name)
  if (!wanted) return samePhone.length === 1 ? samePhone[0] : null

  const sameName = samePhone
    .filter((c) => nameKey(c.name) === wanted)
    .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
  return sameName[0] ?? null
}

type QueryResult = { data: unknown; error: unknown }
type Db = {
  from(table: string): {
    select(cols: string): {
      eq(col: string, val: unknown): {
        or(clause: string): { limit(n: number): PromiseLike<QueryResult> }
      }
    }
  }
}

/**
 * Every guest in the clinic with this number (any stored format), oldest
 * first. Works with the browser, server and admin clients. Never throws: a
 * failed lookup returns [] so intake (e.g. the public website form) keeps working.
 */
export async function findGuestsByPhone(
  db: Db,
  tenantId: string | null | undefined,
  phone: string | null | undefined
): Promise<GuestCandidate[]> {
  const key = phoneKey(phone)
  if (!key || !tenantId) return []
  try {
    // Cheap, selective prefilter in SQL on the last four digits (anywhere in
    // the string, so trailing spaces still match); exact comparison in JS.
    const { data, error } = await db
      .from('guests')
      .select('id, name, phone, created_at')
      .eq('tenant_id', tenantId)
      .or(`phone.like.%${key.slice(-4)}%`)
      .limit(200)
    if (error || !Array.isArray(data)) return []
    return (data as GuestCandidate[])
      .filter((c) => phoneKey(c.phone) === key)
      .sort((a, b) => String(a.created_at ?? '').localeCompare(String(b.created_at ?? '')))
  } catch (e) {
    console.warn('findGuestsByPhone failed', e)
    return []
  }
}

/** The existing guest for this phone + name, by the automatic rule (see chooseGuestMatch). */
export async function findExistingGuest(
  db: Db,
  tenantId: string | null | undefined,
  phone: string | null | undefined,
  name: string | null | undefined
): Promise<GuestCandidate | null> {
  return chooseGuestMatch(await findGuestsByPhone(db, tenantId, phone), phone, name)
}

/** True when the name is empty or a placeholder intake filled in ("Website Enquiry"…). */
export function isMissingName(name: string | null | undefined): boolean {
  return nameKey(name) === ''
}
