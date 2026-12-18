export type EnquiryTimelineEventType =
  | 'created'
  | 'status_changed'
  | 'touch_logged'
  | 'note_added'
  | 'stay_booked'
  | 'stay_recorded'
  | 'review_requested'
  | 'enquiry_date_changed'
  | 'touch_outcome'
  | 'enquiry_edited'
  | 'campaign_reply'

export interface EnquiryTimelineEvent {
  id: string
  enquiry_id: string
  tenant_id: string
  event_type: EnquiryTimelineEventType
  payload: Record<string, unknown>
  created_at: string
}

export interface StayRecord {
  id: string
  enquiry_id: string
  stay_id?: string | null
  guest_id?: string | null
  tenant_id: string
  room_package: string
  notes: string
  feedback: string
  follow_up_plan: string
  follow_up_date?: string | null
  review_requested_at?: string | null
  created_at: string
  updated_at: string
}

export const EVENT_LABELS: Record<EnquiryTimelineEventType, string> = {
  created: 'Enquiry created',
  status_changed: 'Status changed',
  touch_logged: 'Contact attempt logged',
  note_added: 'Note added',
  stay_booked: 'Stay booked',
  stay_recorded: 'Stay record saved',
  review_requested: 'Review requested',
  enquiry_date_changed: 'Enquiry date changed',
  touch_outcome: 'Contact outcome',
  enquiry_edited: 'Details edited',
  campaign_reply: 'Replied to campaign',
}

export const EVENT_COLORS: Record<EnquiryTimelineEventType, string> = {
  created: 'bg-gray-400',
  status_changed: 'bg-amber-400',
  touch_logged: 'bg-blue-400',
  note_added: 'bg-purple-400',
  stay_booked: 'bg-sky-500',
  stay_recorded: 'bg-emerald-500',
  review_requested: 'bg-yellow-400',
  enquiry_date_changed: 'bg-indigo-400',
  touch_outcome: 'bg-blue-500',
  enquiry_edited: 'bg-teal-500',
  campaign_reply: 'bg-orange-500',
}
