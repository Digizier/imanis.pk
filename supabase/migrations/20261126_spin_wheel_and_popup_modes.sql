-- IMANI'S COLLECTION: SPIN & WIN WHEEL POPUP + POPUP MODE SWITCHER MIGRATION
-- Migration: 20261126_spin_wheel_and_popup_modes.sql

-- 1. Extend existing popup_settings with active_popup_type ('welcome' | 'spin' | 'none')
ALTER TABLE public.popup_settings
  ADD COLUMN IF NOT EXISTS active_popup_type TEXT NOT NULL DEFAULT 'welcome';

UPDATE public.popup_settings
SET active_popup_type = CASE WHEN is_enabled = true THEN 'welcome' ELSE 'none' END
WHERE id = 'default' AND active_popup_type IS NULL;

-- 2. Spin Wheel Global Configuration Table
CREATE TABLE IF NOT EXISTS public.spin_wheel_settings (
  id TEXT PRIMARY KEY DEFAULT 'default',
  is_enabled BOOLEAN NOT NULL DEFAULT false,
  delay_seconds INTEGER NOT NULL DEFAULT 2,
  badge_text TEXT NOT NULL DEFAULT 'SPIN & WIN',
  headline TEXT NOT NULL DEFAULT 'Spin & Win Exclusive Rewards!',
  subheadline TEXT NOT NULL DEFAULT 'Enter your genuine details below for 1 free daily spin & instant gift codes.',
  button_text TEXT NOT NULL DEFAULT 'Spin Now',
  footer_note TEXT NOT NULL DEFAULT '1 Free Spin Daily • Valid 24 Hours • Verified Details Required',
  coupon_prefix TEXT NOT NULL DEFAULT 'IMN',
  expiry_hours INTEGER NOT NULL DEFAULT 24,
  max_spins_per_ip_per_day INTEGER NOT NULL DEFAULT 3,
  primary_color TEXT NOT NULL DEFAULT '#a63b7e',
  secondary_color TEXT NOT NULL DEFAULT '#4a1236',
  accent_gold_color TEXT NOT NULL DEFAULT '#f59e0b',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO public.spin_wheel_settings (id)
VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- 3. Spin Wheel Segments (Slices) Table
CREATE TABLE IF NOT EXISTS public.spin_wheel_segments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sort_order INTEGER NOT NULL DEFAULT 0,
  label TEXT NOT NULL,
  win_title TEXT NOT NULL,
  win_description TEXT NOT NULL,
  icon_type TEXT NOT NULL DEFAULT 'ticket',
  reward_type TEXT NOT NULL DEFAULT 'fixed_amount', -- 'fixed_amount' | 'percentage' | 'free_shipping' | 'flat_shipping' | 'free_gift'
  discount_value NUMERIC NOT NULL DEFAULT 0,
  min_spend NUMERIC NOT NULL DEFAULT 0,
  max_discount NUMERIC DEFAULT NULL,
  probability_weight NUMERIC NOT NULL DEFAULT 10,
  is_zero_chance BOOLEAN NOT NULL DEFAULT false,
  is_jackpot BOOLEAN NOT NULL DEFAULT false,
  slice_color TEXT DEFAULT NULL,
  text_color TEXT DEFAULT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Spin Wheel Entries (Captured Leads + Daily Spin Enforcement)
CREATE TABLE IF NOT EXISTS public.spin_wheel_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  spin_date DATE NOT NULL,
  customer_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT NOT NULL,
  phone_normalized TEXT NOT NULL,
  visitor_id TEXT,
  ip_hash TEXT,
  segment_id UUID REFERENCES public.spin_wheel_segments(id) ON DELETE SET NULL,
  prize_label TEXT NOT NULL,
  reward_type TEXT NOT NULL,
  coupon_code TEXT,
  coupon_expires_at TIMESTAMPTZ,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_spin_entries_date_email ON public.spin_wheel_entries (spin_date, email);
CREATE INDEX IF NOT EXISTS idx_spin_entries_date_phone ON public.spin_wheel_entries (spin_date, phone_normalized);
CREATE INDEX IF NOT EXISTS idx_spin_entries_date_visitor ON public.spin_wheel_entries (spin_date, visitor_id);
CREATE INDEX IF NOT EXISTS idx_spin_entries_date_ip ON public.spin_wheel_entries (spin_date, ip_hash);

-- 5. Strict Row Level Security:
-- Probabilities (spin_wheel_segments) and customer PII (spin_wheel_entries) are ONLY accessed via server-side APIs (service_role).
-- Public anon key cannot read spin probabilities or steal customer leads!
ALTER TABLE public.spin_wheel_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spin_wheel_segments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.spin_wheel_entries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Deny anon access spin_wheel_settings" ON public.spin_wheel_settings;
DROP POLICY IF EXISTS "Deny anon access spin_wheel_segments" ON public.spin_wheel_segments;
DROP POLICY IF EXISTS "Deny anon access spin_wheel_entries" ON public.spin_wheel_entries;

-- Ensure coupons table supports metadata columns cleanly
ALTER TABLE public.coupons ADD COLUMN IF NOT EXISTS gift_label TEXT DEFAULT NULL;
