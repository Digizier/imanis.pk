-- IMANI'S COLLECTION: FULL SPIN WHEEL CUSTOMIZATION FIELDS MIGRATION
-- Migration: 20261127_spin_wheel_full_customizability.sql

ALTER TABLE public.spin_wheel_settings
  ADD COLUMN IF NOT EXISTS brand_label TEXT NOT NULL DEFAULT 'Imani''s COLLECTION',
  ADD COLUMN IF NOT EXISTS show_brand_logo BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS hub_text TEXT NOT NULL DEFAULT 'SPIN',
  ADD COLUMN IF NOT EXISTS name_placeholder TEXT NOT NULL DEFAULT 'Your Full Name (e.g. Mrs. Imran)',
  ADD COLUMN IF NOT EXISTS email_placeholder TEXT NOT NULL DEFAULT 'Email Address (e.g. name@gmail.com)',
  ADD COLUMN IF NOT EXISTS phone_placeholder TEXT NOT NULL DEFAULT '03XX XXXXXXX',
  ADD COLUMN IF NOT EXISTS congrats_title TEXT NOT NULL DEFAULT 'Congratulations!',
  ADD COLUMN IF NOT EXISTS congrats_subtitle TEXT NOT NULL DEFAULT 'You won',
  ADD COLUMN IF NOT EXISTS redeem_button_text TEXT NOT NULL DEFAULT 'Redeem & Shop Now',
  ADD COLUMN IF NOT EXISTS daily_limit_note TEXT NOT NULL DEFAULT '1 Daily Free Spin Used • Come back tomorrow for another spin!',
  ADD COLUMN IF NOT EXISTS later_button_text TEXT NOT NULL DEFAULT 'I''ll use it later',
  ADD COLUMN IF NOT EXISTS slice_light_color TEXT NOT NULL DEFAULT '#fff5f8';
