import { supabaseAdmin } from '@/lib/supabase/admin';

export interface PopupBundle {
  popupSettings: any;
  spinSettings: any;
  segments: any[];
}

export function invalidatePopupConfigCache() {
  // Real-time DB reads are used on non-cookie visits; kept as no-op for compatibility
}

export async function getCachedPopupAndSpinConfig(): Promise<PopupBundle> {
  const [{ data: popupData }, { data: spinData }, { data: segData }] = await Promise.all([
    supabaseAdmin.from('popup_settings').select('*').eq('id', 'default').maybeSingle(),
    supabaseAdmin.from('spin_wheel_settings').select('*').eq('id', 'default').maybeSingle(),
    supabaseAdmin
      .from('spin_wheel_segments')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
  ]);

  return {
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
      brand_label: "Imani's COLLECTION",
      show_brand_logo: true,
      headline: 'Spin & Win Exclusive Rewards!',
      subheadline: 'Enter your genuine details below for 1 free daily spin & instant gift codes.',
      hub_text: 'SPIN',
      name_placeholder: 'Your Full Name (e.g. Mrs. Imran)',
      email_placeholder: 'Email Address (e.g. name@gmail.com)',
      phone_placeholder: '03XX XXXXXXX',
      button_text: 'Spin Now',
      footer_note: '1 Free Spin Daily • Valid 24 Hours • Verified Details Required',
      congrats_title: 'Congratulations!',
      congrats_subtitle: 'You won',
      redeem_button_text: 'Redeem & Shop Now',
      daily_limit_note: '1 Daily Free Spin Used • Come back tomorrow for another spin!',
      later_button_text: "I'll use it later",
      coupon_prefix: 'IMN',
      expiry_hours: 24,
      max_spins_per_ip_per_day: 3,
      primary_color: '#a63b7e',
      secondary_color: '#4a1236',
      accent_gold_color: '#f59e0b',
      slice_light_color: '#fff5f8',
    },
    segments: segData || [],
  };
}
