import { supabaseAdmin } from '@/lib/supabase/admin';

interface CachedPopupBundle {
  popupSettings: any;
  spinSettings: any;
  segments: any[];
  expiresAt: number;
}

let cachedBundle: CachedPopupBundle | null = null;
const CACHE_TTL_MS = 60 * 1000; // 60 seconds in-memory cache to minimize Supabase/Cloudflare hits

export function invalidatePopupConfigCache() {
  cachedBundle = null;
}

export async function getCachedPopupAndSpinConfig(forceRefresh = false): Promise<CachedPopupBundle> {
  if (!forceRefresh && cachedBundle && cachedBundle.expiresAt > Date.now()) {
    return cachedBundle;
  }

  const [{ data: popupData }, { data: spinData }, { data: segData }] = await Promise.all([
    supabaseAdmin.from('popup_settings').select('*').eq('id', 'default').maybeSingle(),
    supabaseAdmin.from('spin_wheel_settings').select('*').eq('id', 'default').maybeSingle(),
    supabaseAdmin
      .from('spin_wheel_segments')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  const bundle: CachedPopupBundle = {
    popupSettings: popupData || {
      id: 'default',
      is_enabled: true,
      active_popup_type: 'welcome',
      delay_seconds: 2,
      headline: 'Get Exclusive Discounts on Your First Order!',
      description: 'Subscribe to unlock instant public promo coupons, secret deal alerts & VIP offers!',
      button_text: 'Unlock Promo Coupons 🎉',
      discount_badge_text: 'Welcome Offer',
      require_whatsapp: false,
      frequency_days: 1,
    },
    spinSettings: spinData || {
      id: 'default',
      is_enabled: false,
      delay_seconds: 2,
      badge_text: 'SPIN & WIN',
      headline: 'Spin & Win Exclusive Rewards!',
      subheadline: 'Enter your genuine details below for 1 free daily spin & instant gift codes.',
      button_text: 'Spin Now',
      footer_note: '1 Free Spin Daily • Valid 24 Hours • Verified Details Required',
      coupon_prefix: 'IMN',
      expiry_hours: 24,
      max_spins_per_ip_per_day: 3,
      primary_color: '#a63b7e',
      secondary_color: '#4a1236',
      accent_gold_color: '#f59e0b',
    },
    segments: segData || [],
    expiresAt: Date.now() + CACHE_TTL_MS,
  };

  cachedBundle = bundle;
  return bundle;
}
