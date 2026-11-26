import { Product, QuantityDiscountTier } from '@/types';

export const DEFAULT_QUANTITY_TIERS: QuantityDiscountTier[] = [
  {
    id: 'tier-2',
    quantity: 2,
    discount_type: 'percentage',
    discount_value: 4,
    badge_text: '',
    is_active: true,
  },
  {
    id: 'tier-3',
    quantity: 3,
    discount_type: 'percentage',
    discount_value: 7,
    badge_text: '',
    is_active: true,
  },
  {
    id: 'tier-4',
    quantity: 4,
    discount_type: 'percentage',
    discount_value: 10,
    badge_text: 'Best Value',
    is_active: true,
  },
];

export function parseActiveQuantityTiers(product: Pick<Product, 'quantity_discounts_enabled' | 'quantity_discounts'>): QuantityDiscountTier[] {
  if (!product.quantity_discounts_enabled) return [];

  let raw = product.quantity_discounts;
  if (typeof raw === 'string') {
    try {
      raw = JSON.parse(raw);
    } catch {
      return [];
    }
  }

  if (!Array.isArray(raw)) return [];

  return raw
    .filter((t) => t && t.is_active !== false && Number(t.quantity) >= 2 && Number(t.discount_value) > 0)
    .map((t, idx) => ({
      id: String(t.id || `tier-${t.quantity}-${idx}`),
      quantity: Math.max(2, Math.floor(Number(t.quantity))),
      discount_type: (t.discount_type === 'fixed_amount' ? 'fixed_amount' : 'percentage') as 'percentage' | 'fixed_amount',
      discount_value: Math.max(0, Number(t.discount_value)),
      badge_text: t.badge_text ? String(t.badge_text).trim() : '',
      is_active: true,
    }))
    .sort((a, b) => a.quantity - b.quantity);
}

export function sanitizeTiersForSave(tiers: QuantityDiscountTier[]): QuantityDiscountTier[] {
  return tiers
    .filter((t) => Number(t.quantity) >= 2)
    .map((t, idx) => ({
      id: String(t.id || `tier-${Date.now()}-${idx}`),
      quantity: Math.max(2, Math.min(99, Math.floor(Number(t.quantity)))),
      discount_type: (t.discount_type === 'fixed_amount' ? 'fixed_amount' : 'percentage') as 'percentage' | 'fixed_amount',
      discount_value: Math.max(0, Number(t.discount_value || 0)),
      badge_text: t.badge_text ? String(t.badge_text).trim().slice(0, 24) : '',
      is_active: t.is_active !== false,
    }))
    .sort((a, b) => a.quantity - b.quantity);
}

export function formatTierBadge(tier: Pick<QuantityDiscountTier, 'discount_type' | 'discount_value'>): string {
  if (tier.discount_type === 'fixed_amount') {
    return `Rs. ${Math.round(Number(tier.discount_value)).toLocaleString()} OFF`;
  }
  const pct = Number(tier.discount_value);
  return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}% OFF`;
}

export function calculateTierBundlePricing(
  originalTotal: number,
  tier: Pick<QuantityDiscountTier, 'discount_type' | 'discount_value'>
): { originalTotal: number; discountAmount: number; finalPrice: number } {
  const safeOriginal = Math.max(0, Number(originalTotal || 0));
  let discountAmount = 0;

  if (tier.discount_type === 'percentage') {
    discountAmount = Math.round(safeOriginal * (Number(tier.discount_value || 0) / 100));
  } else {
    discountAmount = Math.min(safeOriginal, Math.round(Number(tier.discount_value || 0)));
  }

  return {
    originalTotal: safeOriginal,
    discountAmount,
    finalPrice: Math.max(0, safeOriginal - discountAmount),
  };
}
