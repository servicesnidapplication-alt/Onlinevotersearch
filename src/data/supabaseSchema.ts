export const SUPABASE_SETUP_SQL = `-- ============================================================
-- NID-API Voter Search — Supabase PostgreSQL Setup Script
-- Run this script once in your Supabase Dashboard -> SQL Editor
-- ============================================================

-- 1. User Profiles & Device Tracking
CREATE TABLE IF NOT EXISTS public.voter_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid TEXT UNIQUE NOT NULL,
  device_fingerprint TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Guest User',
  phone TEXT NOT NULL DEFAULT '',
  assigned_area TEXT NOT NULL DEFAULT 'Unassigned',
  status TEXT NOT NULL DEFAULT 'DEMO' CHECK (status IN ('DEMO', 'PENDING', 'APPROVED', 'BLOCKED')),
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin')),
  request_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_voter_profiles_status ON public.voter_profiles(status);
CREATE INDEX IF NOT EXISTS idx_voter_profiles_fp ON public.voter_profiles(device_fingerprint);

-- 2. Device Approval Requests Queue
CREATE TABLE IF NOT EXISTS public.device_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  requested_area TEXT NOT NULL DEFAULT '',
  note TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'BLOCKED')),
  reviewed_by TEXT DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Global Admin Settings (Kill Switch, DB Delivery Toggle, Push Announcements)
CREATE TABLE IF NOT EXISTS public.admin_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  db_delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  global_kill_switch BOOLEAN NOT NULL DEFAULT FALSE,
  kill_switch_message TEXT NOT NULL DEFAULT 'System maintenance is currently in progress. Please contact the administrator.',
  announcement_active BOOLEAN NOT NULL DEFAULT FALSE,
  announcement_title TEXT NOT NULL DEFAULT '',
  announcement_body TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.admin_settings (id, db_delivery_enabled, global_kill_switch)
VALUES (1, TRUE, FALSE)
ON CONFLICT (id) DO NOTHING;

-- 4. Audit Logs
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  uid TEXT NOT NULL,
  device_fingerprint TEXT NOT NULL,
  action TEXT NOT NULL,
  details TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at ON public.audit_logs(created_at DESC);

-- 5. Enable Row Level Security (RLS)
ALTER TABLE public.voter_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.device_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- 6. Policies for Publishable/Anon Client Access (Scoped to app tables)
-- NOTE: For stricter production security, replace open policies with Supabase Auth JWT claims.
DROP POLICY IF EXISTS "Allow read voter_profiles" ON public.voter_profiles;
CREATE POLICY "Allow read voter_profiles" ON public.voter_profiles
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow upsert voter_profiles" ON public.voter_profiles;
CREATE POLICY "Allow upsert voter_profiles" ON public.voter_profiles
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow update voter_profiles" ON public.voter_profiles;
CREATE POLICY "Allow update voter_profiles" ON public.voter_profiles
  FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow all device_requests" ON public.device_requests;
CREATE POLICY "Allow all device_requests" ON public.device_requests
  FOR ALL USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read admin_settings" ON public.admin_settings;
CREATE POLICY "Allow read admin_settings" ON public.admin_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Allow update admin_settings" ON public.admin_settings;
CREATE POLICY "Allow update admin_settings" ON public.admin_settings
  FOR UPDATE USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Allow insert admin_settings" ON public.admin_settings;
CREATE POLICY "Allow insert admin_settings" ON public.admin_settings
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow insert audit_logs" ON public.audit_logs;
CREATE POLICY "Allow insert audit_logs" ON public.audit_logs
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Allow read audit_logs" ON public.audit_logs;
CREATE POLICY "Allow read audit_logs" ON public.audit_logs
  FOR SELECT USING (true);
`;
