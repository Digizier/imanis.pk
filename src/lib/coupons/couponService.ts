import { supabase } from '@/lib/supabase/client';
import { CouponItem } from '@/app/admin/coupons/page';

export interface CouponValidationResult {
  success: boolean;
  code?: string;
  discountType?: string;
  discountValue?: number;
  maxDiscount?: number | null;
  minSpend?: number;
  discountAmount?: number;
  shippingFeeOverride?: number | null;
  giftDescription?: string | null;
  message: string;
}

export async function validateCouponCode(code: string, subtotal: number): Promise<CouponValidationResult> {
  const cleanCode = code.trim().toUpperCase();

  if (!cleanCode) {
    return { success: false, message: 'Please enter a coupon code.' };
  }

  // Fetch active coupon from Supabase DB
  const { data, error } = await supabase
    .from('coupons')
    .select('*')
    .eq('code', cleanCode)
    .eq('is_active', true)
    .maybeSingle();

  if (error || !data) {
    return { success: false, message: 'Invalid coupon code. Please check and try again.' };
  }

  const coupon = data as CouponItem & {
    expires_at?: string | null;
    times_used?: number | null;
    gift_label?: string | null;
  };

  // Check Validity Dates (valid_from / valid_until / expires_at)
  const now = new Date();
  if (coupon.valid_from && new Date(coupon.valid_from) > now) {
    return { success: false, message: `Coupon ${coupon.code} is not active yet.` };
  }
  const expiryDate = coupon.valid_until || coupon.expires_at;
  if (expiryDate && new Date(expiryDate) < now) {
    return { success: false, message: `Coupon ${coupon.code} has expired.` };
  }

  // Check Usage Limit
  const currentUses = Math.max(Number(coupon.used_count || 0), Number(coupon.times_used || 0));
  if (coupon.usage_limit && coupon.usage_limit > 0 && currentUses >= coupon.usage_limit) {
    return { success: false, message: `Coupon ${coupon.code} has already been redeemed.` };
  }

  // Check Minimum Order Amount
  if (coupon.min_spend && subtotal < coupon.min_spend) {
    return {
      success: false,
      message: `Minimum spend of Rs. ${Number(coupon.min_spend).toLocaleString()} required for code ${coupon.code}.`,
    };
  }

  // Calculate Discount / Shipping Override / Free Gift
  let discount = 0;
  let shippingFeeOverride: number | null = null;
  let giftDescription: string | null = null;
  let message = `Coupon "${coupon.code}" applied successfully!`;

  if (coupon.discount_type === 'percentage') {
    discount = Math.round(subtotal * (coupon.discount_value / 100));
    if (coupon.max_discount && discount > coupon.max_discount) {
      discount = coupon.max_discount;
    }
    message = `Coupon "${coupon.code}" applied! You saved Rs. ${discount.toLocaleString()}.`;
  } else if (coupon.discount_type === 'fixed_amount') {
    discount = Math.min(subtotal, coupon.discount_value);
    message = `Coupon "${coupon.code}" applied! You saved Rs. ${discount.toLocaleString()}.`;
  } else if (coupon.discount_type === 'free_shipping') {
    shippingFeeOverride = 0;
    message = `Coupon "${coupon.code}" applied! Enjoy 100% FREE Delivery on this order.`;
  } else if (coupon.discount_type === 'flat_shipping') {
    shippingFeeOverride = Math.max(0, Number(coupon.discount_value || 0));
    message = `Coupon "${coupon.code}" applied! Flat Rs. ${shippingFeeOverride} Delivery unlocked.`;
  } else if (coupon.discount_type === 'free_gift') {
    giftDescription = coupon.gift_label || coupon.description || 'Free Spin & Win Gift';
    message = `Prize Code "${coupon.code}" applied! "${giftDescription}" will be included with your order.`;
  }

  return {
    success: true,
    code: coupon.code,
    discountType: coupon.discount_type,
    discountValue: Number(coupon.discount_value || 0),
    maxDiscount: coupon.max_discount ? Number(coupon.max_discount) : null,
    minSpend: Number(coupon.min_spend || 0),
    discountAmount: discount,
    shippingFeeOverride,
    giftDescription,
    message,
  };
}

export async function fetchPublicCoupons(): Promise<CouponItem[]> {
  const { data } = await supabase
    .from('coupons')
    .select('*')
    .eq('is_public', true)
    .eq('is_active', true)
    .order('discount_value', { ascending: false });

  const now = new Date();
  return ((data as any[]) || []).filter((c) => {
    if (c.valid_from && new Date(c.valid_from) > now) return false;
    if (c.valid_until && new Date(c.valid_until) < now) return false;
    return true;
  }) as CouponItem[];
}
