-- ResortFlow CRM — D1 (SQLite) schema.
-- Every business table carries tenant_id. Multi-tenant isolation is enforced in
-- lib/supabase/d1-shim.ts and in every route handler.

-- Tenants (one row per resort property)
CREATE TABLE IF NOT EXISTS tenants (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  phone TEXT,
  whatsapp_number TEXT,
  digest_email TEXT,
  digest_last_sent_at TEXT,
  logo_url TEXT,
  brand_color TEXT DEFAULT '#0f6a5f',
  tagline TEXT,
  address TEXT,
  website_wa_number TEXT,
  website_tel_number TEXT,
  widget_message_template TEXT DEFAULT 'Hi, I''m {name}. I''d like to enquire about {interest}.',
  reminder_template TEXT DEFAULT 'Hi {name}, a quick reminder from {tenant_name}: your stay starts on {date}. We look forward to hosting you!',
  confirmation_template TEXT DEFAULT 'Hi {name}, your stay at {tenant_name} is confirmed for {date_range}. Reply here if you need to make a change.',
  quick_reply_templates TEXT DEFAULT '[{"id":"follow-up","label":"Gentle follow-up","body":"Hi {name}, just following up from {tenant_name}. Can we help with your stay enquiry?"},{"id":"availability","label":"Availability","body":"Hi {name}, we have a few dates open this season. Reply and we will hold them for you."},{"id":"reminder","label":"Reminder","body":"Hi {name}, a quick reminder from {tenant_name}. Let us know if you have any questions."}]',
  digest_enabled INTEGER DEFAULT 1,
  reminders_enabled INTEGER DEFAULT 1,
  google_review_url TEXT,
  review_request_template TEXT DEFAULT 'Hi {name}, thank you for staying with {tenant_name}. If you have a minute, a Google review would really help other guests find us: {review_link}',
  review_nudge_template TEXT DEFAULT 'Hi {name}, a gentle reminder from {tenant_name}. If you get a moment, we would be grateful for a quick Google review: {review_link} Thank you!',
  review_nudge_after_days INTEGER DEFAULT 5,
  review_close_after_days INTEGER DEFAULT 7,
  reviews_enabled INTEGER DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Per-tenant settings that used to live in environment variables (non-secret).
-- Secrets (WhatsApp token, Resend key, OpenAI key) stay as Worker secrets.
CREATE TABLE IF NOT EXISTS tenant_settings (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  key TEXT NOT NULL,
  value TEXT,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (tenant_id, key)
);

-- Local Users table (replacing auth.users)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  salt TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Profiles — roles: manager (full access), sales (enquiries, guests, campaigns),
-- front_desk (today, arrivals, enquiries, guest notes, review nudges)
CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('manager', 'sales', 'front_desk')),
  full_name TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_profiles_tenant ON profiles (tenant_id, role);

-- Guests (was patients) with preferences, consent and stay history
CREATE TABLE IF NOT EXISTS guests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL DEFAULT 'Others',
  notes TEXT,
  dob TEXT,
  gender TEXT,
  address TEXT,
  city TEXT,
  preferences TEXT,
  emergency_contact TEXT,
  preferred_channel TEXT DEFAULT 'whatsapp' CHECK (preferred_channel IN ('whatsapp', 'email', 'phone')),
  whatsapp_opt_in INTEGER NOT NULL DEFAULT 0,
  whatsapp_opt_in_at TEXT,
  whatsapp_opt_in_source TEXT,
  email_opt_in INTEGER NOT NULL DEFAULT 0,
  email_opt_in_at TEXT,
  email_opt_in_source TEXT,
  unsubscribed_at TEXT,
  guest_type TEXT CHECK (guest_type IN ('couple', 'family', 'corporate', 'event')),
  birthday TEXT,
  anniversary TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_guests_tenant_name ON guests (tenant_id, name);
CREATE INDEX IF NOT EXISTS idx_guests_tenant_phone ON guests (tenant_id, phone);

-- Tags & segmentation
CREATE TABLE IF NOT EXISTS tags (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  category TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(tenant_id, name)
);

CREATE TABLE IF NOT EXISTS guest_tags (
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (guest_id, tag_id)
);

CREATE INDEX IF NOT EXISTS idx_guest_tags_tenant_tag ON guest_tags (tenant_id, tag_id);

CREATE TABLE IF NOT EXISTS saved_segments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  filter_json TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Rooms & packages (was treatments). type: stay, dining, wellness, event
CREATE TABLE IF NOT EXISTS rooms_packages (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  type TEXT NOT NULL DEFAULT 'stay' CHECK (type IN ('stay', 'dining', 'wellness', 'event')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  UNIQUE(tenant_id, name)
);

-- Enquiries (was leads)
CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  guest_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  source TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'interested', 'follow_up', 'converted', 'lost')),
  lost_reason TEXT,
  notes TEXT,
  converted_guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
  touch_count INTEGER NOT NULL DEFAULT 0,
  last_contacted_at TEXT,
  follow_up_due_at TEXT,
  room_or_package_interest TEXT,
  check_in_date TEXT,
  check_out_date TEXT,
  party_size INTEGER,
  source_campaign_id TEXT REFERENCES campaigns(id) ON DELETE SET NULL,
  assigned_to TEXT REFERENCES users(id) ON DELETE SET NULL,
  first_page_seen TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  raw_payload TEXT DEFAULT '{}',
  -- When the enquiry actually came in (staff can backdate it); created_at is when it was entered.
  received_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Enquiries inserted without a received_at arrived when added.
CREATE TRIGGER IF NOT EXISTS enquiries_default_received_at
AFTER INSERT ON enquiries
FOR EACH ROW WHEN NEW.received_at IS NULL
BEGIN
  UPDATE enquiries
  SET received_at = strftime('%Y-%m-%dT%H:%M:%fZ', COALESCE(NEW.created_at, CURRENT_TIMESTAMP))
  WHERE rowid = NEW.rowid;
END;

CREATE INDEX IF NOT EXISTS idx_enquiries_tenant_received_at ON enquiries (tenant_id, received_at);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant_status ON enquiries (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_enquiries_tenant_campaign ON enquiries (tenant_id, source_campaign_id);

-- Website Events table (anonymous clicks, widget opens, webhook debugging)
CREATE TABLE IF NOT EXISTS website_events (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  source TEXT,
  page TEXT,
  referrer TEXT,
  device TEXT,
  ip TEXT,
  utm_source TEXT,
  utm_medium TEXT,
  utm_campaign TEXT,
  raw_payload TEXT DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Stays (was appointments). A stay is a date range, not a single time slot.
CREATE TABLE IF NOT EXISTS stays (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  guest_id TEXT REFERENCES guests(id) ON DELETE CASCADE NOT NULL,
  check_in_date TEXT NOT NULL,
  check_out_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed', 'checked_in', 'checked_out', 'cancelled')),
  room_package TEXT,
  host_name TEXT,
  party_size INTEGER,
  notes TEXT,
  cancellation_reason TEXT,
  reminder_day_before_sent INTEGER DEFAULT 0,
  reminder_day_of_sent INTEGER DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_stays_tenant_checkin ON stays (tenant_id, check_in_date);
CREATE INDEX IF NOT EXISTS idx_stays_tenant_guest ON stays (tenant_id, guest_id);

-- Guest Contact Logs
CREATE TABLE IF NOT EXISTS guest_contact_logs (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  guest_id TEXT REFERENCES guests(id) ON DELETE CASCADE NOT NULL,
  body TEXT NOT NULL,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Push Subscriptions
CREATE TABLE IF NOT EXISTS push_subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  subscription_json TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Enquiry Timeline
CREATE TABLE IF NOT EXISTS enquiry_timeline (
  id TEXT PRIMARY KEY,
  enquiry_id TEXT NOT NULL REFERENCES enquiries(id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL,
  payload TEXT NOT NULL DEFAULT '{}',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_enquiry_timeline_enquiry ON enquiry_timeline (enquiry_id, created_at);

-- Stay / booking records captured when an enquiry is converted
CREATE TABLE IF NOT EXISTS stay_records (
  id TEXT PRIMARY KEY,
  tenant_id TEXT REFERENCES tenants(id) ON DELETE CASCADE NOT NULL,
  enquiry_id TEXT NOT NULL UNIQUE REFERENCES enquiries(id) ON DELETE CASCADE,
  stay_id TEXT REFERENCES stays(id) ON DELETE SET NULL,
  guest_id TEXT REFERENCES guests(id) ON DELETE SET NULL,
  room_package TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  feedback TEXT NOT NULL DEFAULT '',
  follow_up_plan TEXT NOT NULL DEFAULT '',
  follow_up_date TEXT,
  review_requested_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

-- Deleted enquiries: why, by whom, and a snapshot of the row
CREATE TABLE IF NOT EXISTS enquiry_deletions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  enquiry_id TEXT NOT NULL,
  guest_name TEXT,
  phone TEXT,
  reason TEXT NOT NULL,
  enquiry_snapshot TEXT NOT NULL DEFAULT '{}',
  deleted_by TEXT,
  deleted_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_enquiry_deletions_tenant_deleted_at ON enquiry_deletions (tenant_id, deleted_at);

-- Backup runs (nightly CSV export to R2 + Google Sheet mirror; see lib/nightly-backup.ts)
CREATE TABLE IF NOT EXISTS backup_runs (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  triggered_by TEXT NOT NULL,
  status TEXT NOT NULL,
  row_count INTEGER NOT NULL DEFAULT 0,
  file_key TEXT,
  sheet_synced INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  ran_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_backup_runs_kind_ran_at ON backup_runs (kind, ran_at);

-- Google review requests, one row per ask (see lib/review-requests.ts)
CREATE TABLE IF NOT EXISTS review_requests (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  stay_id TEXT REFERENCES stays(id) ON DELETE SET NULL,
  code TEXT NOT NULL UNIQUE,
  phone TEXT NOT NULL,
  message TEXT NOT NULL,
  asked_at TEXT NOT NULL,
  asked_by TEXT,
  nudged_at TEXT,
  nudged_by TEXT,
  nudge_message TEXT,
  first_opened_at TEXT,
  last_opened_at TEXT,
  open_count INTEGER NOT NULL DEFAULT 0,
  reviewed_at TEXT,
  reviewed_by TEXT,
  review_source TEXT,
  google_review_id TEXT,
  closed_at TEXT,
  cancelled_at TEXT,
  cancelled_by TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_review_requests_tenant_asked ON review_requests (tenant_id, asked_at);
CREATE INDEX IF NOT EXISTS idx_review_requests_tenant_guest ON review_requests (tenant_id, guest_id);

-- 2. Creative & Template Library
CREATE TABLE IF NOT EXISTS campaign_creatives (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  season_tag TEXT,
  channel TEXT NOT NULL CHECK(channel IN ('whatsapp', 'email', 'both')),
  media_r2_key TEXT,
  body_template TEXT,
  subject_template TEXT,
  wa_template_name TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_creatives_tenant_season ON campaign_creatives (tenant_id, season_tag);

-- 3. Campaigns & recipient tracking
CREATE TABLE IF NOT EXISTS campaigns (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  channel TEXT NOT NULL CHECK(channel IN ('whatsapp', 'email')),
  segment_id TEXT REFERENCES saved_segments(id) ON DELETE SET NULL,
  creative_id TEXT REFERENCES campaign_creatives(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft', 'scheduled', 'sending', 'completed', 'paused')),
  daily_cap INTEGER NOT NULL DEFAULT 30,
  scheduled_at TEXT,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  started_at TEXT,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_campaigns_tenant_status ON campaigns (tenant_id, status);

CREATE TABLE IF NOT EXISTS campaign_recipients (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
  campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
  guest_id TEXT NOT NULL REFERENCES guests(id) ON DELETE CASCADE,
  channel_address TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued', 'sent', 'delivered', 'read', 'failed', 'opted_out')),
  provider_message_id TEXT,
  error_reason TEXT,
  queued_at TEXT DEFAULT CURRENT_TIMESTAMP,
  sent_at TEXT,
  delivered_at TEXT,
  opened_at TEXT,
  clicked_at TEXT,
  bounced_at TEXT,
  replied_at TEXT,
  followup_enquiry_id TEXT REFERENCES enquiries(id) ON DELETE SET NULL,
  UNIQUE(campaign_id, guest_id)
);

CREATE INDEX IF NOT EXISTS idx_campaign_recipients_tenant_sent ON campaign_recipients (tenant_id, sent_at);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_campaign_status ON campaign_recipients (campaign_id, status);
CREATE INDEX IF NOT EXISTS idx_campaign_recipients_provider ON campaign_recipients (provider_message_id);
