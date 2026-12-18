import { signToken, verifyToken } from '@/lib/supabase/d1-shim'
import { firstName, renderTemplate } from '@/lib/settings'
import type { CampaignCreative, Guest, Tenant } from '@/types'

/** Signed one-click unsubscribe token: `${guestId}:${tenantId}` + HMAC. URL-safe. */
export async function createUnsubscribeToken(guestId: string, tenantId: string): Promise<string> {
  return signToken(`${guestId}:${tenantId}`)
}

export async function readUnsubscribeToken(token: string): Promise<{ guestId: string; tenantId: string } | null> {
  try {
    const data = await verifyToken(decodeURIComponent(token))
    if (!data) return null
    const [guestId, tenantId] = data.split(':')
    if (!guestId || !tenantId) return null
    return { guestId, tenantId }
  } catch {
    return null
  }
}

export function unsubscribeUrl(token: string, appUrl?: string | null): string {
  const base = (appUrl || process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  return `${base}/api/unsubscribe/${token}`
}

export function publicAssetUrl(key: string | null | undefined, appUrl?: string | null): string | null {
  if (!key) return null
  const base = (appUrl || process.env.NEXT_PUBLIC_APP_URL || '').replace(/\/$/, '')
  return `${base}/api/assets/${key}`
}

export function campaignTemplateVars(guest: Pick<Guest, 'name'>, tenant: Pick<Tenant, 'name'>, extra: Record<string, string> = {}) {
  return {
    name: guest.name || 'there',
    first_name: firstName(guest.name),
    tenant_name: tenant.name || 'us',
    ...extra,
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
}

function textToHtml(text: string): string {
  return escapeHtml(text).replace(/\r?\n/g, '<br>')
}

/** Render an email campaign body (HTML or plain text) with tokens, media and an unsubscribe footer. */
export function buildCampaignEmail(params: {
  creative: Pick<CampaignCreative, 'body_template' | 'media_r2_key'> | null
  guest: Pick<Guest, 'name'>
  tenant: Pick<Tenant, 'name'>
  unsubscribeLink: string
  appUrl?: string | null
}): { subject: string; html: string; text: string } {
  const { creative, guest, tenant, unsubscribeLink, appUrl } = params
  const vars = campaignTemplateVars(guest, tenant, { unsubscribe_url: unsubscribeLink })
  const rawBody = creative?.body_template?.trim() || `Hi {first_name}, greetings from {tenant_name}.`
  const rendered = renderTemplate(rawBody, vars)
  const bodyHtml = /<[a-z][\s\S]*>/i.test(rendered) ? rendered : textToHtml(rendered)
  const mediaUrl = publicAssetUrl(creative?.media_r2_key, appUrl)
  const mediaHtml = mediaUrl
    ? `<p><img src="${escapeHtml(mediaUrl)}" alt="" style="max-width:100%;height:auto;border-radius:8px" /></p>`
    : ''
  const safeUnsub = escapeHtml(unsubscribeLink)
  const html =
    `<div style="font-family:system-ui,-apple-system,Segoe UI,sans-serif;font-size:15px;line-height:1.5;color:#1f2937">` +
    mediaHtml +
    `<div>${bodyHtml}</div>` +
    `<hr style="border:none;border-top:1px solid #e5e7eb;margin:24px 0 12px" />` +
    `<p style="font-size:12px;color:#6b7280">You receive this because you opted in to updates from ${escapeHtml(tenant.name || 'us')}. ` +
    `<a href="${safeUnsub}" style="color:#6b7280">Unsubscribe</a></p>` +
    `</div>`
  const text =
    rendered.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() +
    `\n\nUnsubscribe: ${unsubscribeLink}`
  return { subject: '', html, text }
}

export function renderCampaignSubject(creative: Pick<CampaignCreative, 'subject_template'> | null, guest: Pick<Guest, 'name'>, tenant: Pick<Tenant, 'name'>): string {
  const raw = creative?.subject_template?.trim() || `A note from {tenant_name}`
  return renderTemplate(raw, campaignTemplateVars(guest, tenant))
}

export function renderWhatsAppFallback(
  creative: Pick<CampaignCreative, 'body_template'> | null,
  guest: Pick<Guest, 'name'>,
  tenant: Pick<Tenant, 'name'>
): string {
  const raw = creative?.body_template?.trim() || `Hi {first_name}, greetings from {tenant_name}.`
  return `${renderTemplate(raw, campaignTemplateVars(guest, tenant))}\n\nReply STOP to opt out.`
}
