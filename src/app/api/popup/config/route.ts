import { NextRequest, NextResponse } from 'next/server';
import { getCachedPopupAndSpinConfig } from '@/lib/spinWheel/serverCache';
import { getPakistanDateString, getSecondsUntilPakistanMidnight } from '@/lib/spinWheel/validation';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const todayPKT = getPakistanDateString();
    const seenCookie = req.cookies.get('imanis_popup_seen_date')?.value;
    const spinDoneCookie = req.cookies.get('imanis_spin_done_date')?.value;
    const visitorId = req.cookies.get('imanis_spin_vid')?.value;

    const bundle = await getCachedPopupAndSpinConfig();
    const popupSettings = bundle.popupSettings;
    const activeMode: 'welcome' | 'spin' | 'none' =
      popupSettings.active_popup_type ||
      (bundle.spinSettings?.is_enabled ? 'spin' : popupSettings.is_enabled ? 'welcome' : 'none');

    if (activeMode === 'none') {
      return NextResponse.json(
        { activeMode: 'none', shouldShow: false },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    if (activeMode === 'welcome') {
      return NextResponse.json(
        {
          activeMode: 'welcome',
          shouldShow: Boolean(popupSettings.is_enabled),
          welcomeSettings: popupSettings,
        },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // Mode === 'spin': Short-circuit immediately if user already saw/dismissed or spun today (0 DB reads)
    if (seenCookie === todayPKT || spinDoneCookie === todayPKT) {
      return NextResponse.json(
        { activeMode: 'spin', shouldShow: false, reason: 'already_seen_today' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    // If visitor cookie exists, verify against DB so local/session tricks can't bypass daily limit
    if (visitorId) {
      const { data: existingSpin } = await supabaseAdmin
        .from('spin_wheel_entries')
        .select('id')
        .eq('spin_date', todayPKT)
        .eq('visitor_id', visitorId)
        .limit(1)
        .maybeSingle();

      if (existingSpin) {
        const res = NextResponse.json(
          { activeMode: 'spin', shouldShow: false, reason: 'already_spun_today' },
          { headers: { 'Cache-Control': 'no-store, max-age=0' } }
        );
        res.cookies.set('imanis_spin_done_date', todayPKT, {
          httpOnly: true,
          sameSite: 'lax',
          path: '/',
          maxAge: getSecondsUntilPakistanMidnight(),
        });
        return res;
      }
    }

    // Sanitize spin segments: NEVER expose probability_weight or is_zero_chance to the client!
    const activeSegments = (bundle.segments || [])
      .filter((s: any) => s.is_active !== false)
      .map((s: any) => ({
        id: s.id,
        sort_order: s.sort_order,
        label: s.label,
        icon_type: s.icon_type,
        reward_type: s.reward_type,
        discount_value: Number(s.discount_value || 0),
        min_spend: Number(s.min_spend || 0),
        is_jackpot: Boolean(s.is_jackpot),
        slice_color: s.slice_color || null,
        text_color: s.text_color || null,
      }));

    if (activeSegments.length < 2) {
      return NextResponse.json(
        { activeMode: 'spin', shouldShow: false, reason: 'insufficient_segments' },
        { headers: { 'Cache-Control': 'no-store, max-age=0' } }
      );
    }

    const s = bundle.spinSettings;
    return NextResponse.json(
      {
        activeMode: 'spin',
        shouldShow: true,
        spinSettings: {
          delay_seconds: Number(s.delay_seconds ?? 2),
          badge_text: s.badge_text || 'SPIN & WIN',
          brand_label: s.brand_label ?? "Imani's COLLECTION",
          show_brand_logo: s.show_brand_logo !== false,
          headline: s.headline || 'Spin & Win Exclusive Rewards!',
          subheadline: s.subheadline || 'Enter your genuine details below for 1 free daily spin.',
          hub_text: s.hub_text || 'SPIN',
          name_placeholder: s.name_placeholder || 'Your Full Name (e.g. Mrs. Imran)',
          email_placeholder: s.email_placeholder || 'Email Address (e.g. name@gmail.com)',
          phone_placeholder: s.phone_placeholder || '03XX XXXXXXX',
          button_text: s.button_text || 'Spin Now',
          footer_note: s.footer_note || '1 Free Spin Daily • Valid 24 Hours',
          congrats_title: s.congrats_title || 'Congratulations!',
          congrats_subtitle: s.congrats_subtitle || 'You won',
          redeem_button_text: s.redeem_button_text || 'Redeem & Shop Now',
          daily_limit_note: s.daily_limit_note || '1 Daily Free Spin Used • Come back tomorrow for another spin!',
          later_button_text: s.later_button_text || "I'll use it later",
          expiry_hours: Number(s.expiry_hours ?? 24),
          primary_color: s.primary_color || '#a63b7e',
          secondary_color: s.secondary_color || '#4a1236',
          accent_gold_color: s.accent_gold_color || '#f59e0b',
          slice_light_color: s.slice_light_color || '#fff5f8',
        },
        segments: activeSegments,
      },
      { headers: { 'Cache-Control': 'no-store, max-age=0' } }
    );
  } catch (err) {
    console.error('Error in GET /api/popup/config:', err);
    return NextResponse.json({ activeMode: 'none', shouldShow: false }, { status: 200 });
  }
}
