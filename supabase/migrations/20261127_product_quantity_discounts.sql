-- IMANI'S COLLECTION: PRODUCT QUANTITY / BUNDLE DISCOUNTS MIGRATION
-- Migration: 20261127_product_quantity_discounts.sql

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS quantity_discounts_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS quantity_discounts JSONB NOT NULL DEFAULT '[]'::jsonb;
