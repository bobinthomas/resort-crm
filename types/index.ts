export type EnquirySource =
  | 'WOM'
  | 'Google'
  | 'Instagram'
  | 'Walk-in'
  | 'Travel Portal'
  | 'OTA'
  | 'Referral'
  | 'Campaign'
  | 'Others'
  | 'WhatsApp'
  | 'Website WhatsApp'
  | 'Website Call'
  | 'Website Form'

export type EnquiryStatus = 'new' | 'contacted' | 'interested' | 'follow_up' | 'converted' | 'lost'

export type StayStatus = 'confirmed' | 'checked_in' | 'checked_out' | 'cancelled'

export type UserRole = 'manager' | 'sales' | 'front_desk'

export type GuestType = 'couple' | 'family' | 'corporate' | 'event'

export type PreferredChannel = 'whatsapp' | 'email' | 'phone'

export type RoomPackageType = 'stay' | 'dining' | 'wellness' | 'event'

export interface Enquiry {
  id: string
  tenant_id: string
  guest_name: string
  phone: string
  email?: string | null
  source: EnquirySource
  status: EnquiryStatus
  lost_reason?: string
  notes?: string
  room_or_package_interest?: string
  check_in_date?: string | null
  check_out_date?: string | null
  party_size?: number | null
  source_campaign_id?: string | null
  assigned_to?: string | null
  first_page_seen?: string
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
  raw_payload?: Record<string, any>
  converted_guest_id?: string | null
  /** Logged outbound contact attempts */
  touch_count?: number
  /** Last time staff reached out (call / WhatsApp log) */
  last_contacted_at?: string | null
  /** Next follow-up deadline */
  follow_up_due_at?: string | null
  /** When the enquiry actually came in — staff can backdate it. Read via enquiryReceivedAt(). */
  received_at?: string | null
  created_at: string
  updated_at: string
}

export interface Guest {
  id: string
  tenant_id: string
  name: string
  phone: string
  email?: string
  source: EnquirySource
  notes?: string
  dob?: string
  gender?: string
  address?: string
  city?: string
  preferences?: string
  emergency_contact?: string
  preferred_channel?: PreferredChannel
  whatsapp_opt_in?: boolean | number
  whatsapp_opt_in_at?: string | null
  whatsapp_opt_in_source?: string | null
  email_opt_in?: boolean | number
  email_opt_in_at?: string | null
  email_opt_in_source?: string | null
  unsubscribed_at?: string | null
  guest_type?: GuestType | null
  birthday?: string | null
  anniversary?: string | null
  /** Tag names attached via guest_tags (attached by the guests page / API). */
  tags?: string[]
  created_at: string
  updated_at: string
}

export interface Stay {
  id: string
  tenant_id: string
  guest_id: string
  guest?: Pick<Guest, 'name' | 'phone'>
  check_in_date: string
  check_out_date: string
  status: StayStatus
  room_package?: string | null
  host_name?: string | null
  party_size?: number | null
  notes?: string
  cancellation_reason?: string
  reminder_day_before_sent: boolean
  reminder_day_of_sent: boolean
  created_at: string
  updated_at: string
}

export interface Tenant {
  id: string
  name: string
  phone?: string
  whatsapp_number?: string
  digest_email?: string | null
  digest_last_sent_at?: string | null
  created_at: string
}

export interface Profile {
  id: string
  tenant_id: string
  role: UserRole
  full_name: string
}

export interface RoomPackage {
  id: string
  tenant_id: string
  name: string
  type: RoomPackageType
  active: boolean | number
}

export interface Tag {
  id: string
  tenant_id: string
  name: string
  category?: string | null
}

export interface SavedSegment {
  id: string
  tenant_id: string
  name: string
  filter_json: SegmentFilter
  created_by: string
  created_at: string
}

export type SegmentFilter = {
  tags?: string[]
  guest_type?: GuestType | ''
  opt_in?: 'whatsapp' | 'email' | ''
  stayed_before?: boolean
  last_stay_before?: string
  last_stay_after?: string
  created_after?: string
}

export type CampaignChannel = 'whatsapp' | 'email'
export type CampaignStatus = 'draft' | 'scheduled' | 'sending' | 'completed' | 'paused'
export type RecipientStatus = 'queued' | 'sent' | 'delivered' | 'read' | 'failed' | 'opted_out'

export interface CampaignCreative {
  id: string
  tenant_id: string
  title: string
  season_tag?: string | null
  channel: 'whatsapp' | 'email' | 'both'
  media_r2_key?: string | null
  body_template?: string | null
  subject_template?: string | null
  wa_template_name?: string | null
  created_at: string
  updated_at?: string
}

export interface Campaign {
  id: string
  tenant_id: string
  name: string
  channel: CampaignChannel
  segment_id?: string | null
  creative_id?: string | null
  status: CampaignStatus
  daily_cap: number
  scheduled_at?: string | null
  created_by?: string | null
  started_at?: string | null
  created_at: string
  updated_at?: string
}

export interface CampaignRecipient {
  id: string
  tenant_id: string
  campaign_id: string
  guest_id: string
  channel_address: string
  status: RecipientStatus
  provider_message_id?: string | null
  error_reason?: string | null
  queued_at?: string
  sent_at?: string | null
  delivered_at?: string | null
  opened_at?: string | null
  clicked_at?: string | null
  bounced_at?: string | null
  replied_at?: string | null
  followup_enquiry_id?: string | null
}

// Dashboard
export interface SourceMetric {
  source: string
  calls: number
  conversions: number
  conversion_rate: number
}

export interface DashboardKpi {
  value: number | null
  delta: number
  series: number[]
}

export interface DashboardFunnelStep {
  stage: string
  value: number
  pct: number
}

export interface DashboardResponse {
  kpis: {
    totalEnquiries: DashboardKpi
    converted: DashboardKpi
    conversionRate: DashboardKpi
    stays: DashboardKpi
    cancelledStays: DashboardKpi
  }
  bySource: Array<{
    source: string
    calls: number
    converted: number
  }>
  byInterest?: Array<{
    treatment: string
    count: number
  }>
  funnel: DashboardFunnelStep[]
}

/** One Google review ask (table review_requests). State is computed, see lib/review-requests.ts. */
export interface ReviewRequest {
  id: string
  tenant_id: string
  guest_id: string
  stay_id: string | null
  code: string
  phone: string
  message: string
  asked_at: string
  asked_by: string | null
  nudged_at: string | null
  nudged_by: string | null
  nudge_message: string | null
  first_opened_at: string | null
  last_opened_at: string | null
  open_count: number
  reviewed_at: string | null
  reviewed_by: string | null
  review_source: 'staff' | 'google_match' | null
  google_review_id: string | null
  closed_at: string | null
  cancelled_at: string | null
  cancelled_by: string | null
  created_at: string
  updated_at: string
}

export type ReviewRequestState = 'waiting' | 'nudge_due' | 'nudged' | 'reviewed' | 'no_review' | 'cancelled'
