import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { invalidatePopupConfigCache } from '@/lib/spinWheel/serverCache';

export const dynamic = 'force-dynamic';

function isAdminAuthorized(req: NextRequest): boolean {
  const sessionCookie = req.cookies.get('imanis_admin_session')?.value;
  const sessionHeader = req.headers.get('x-admin-session');
  return sessionCookie === 'authenticated' || sessionHeader === 'authenticated';
}

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [{ data: popupData }, { data: spinData }, { data: segData }, { data: entriesData }] = await Promise.all([
      supabaseAdmin.from('popup_settings').select('*').eq('id', 'default').maybeSingle(),
      supabaseAdmin.from('spin_wheel_settings').select('*').eq('id', 'default').maybeSingle(),
      supabaseAdmin
        .from('spin_wheel_segments')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabaseAdmin
        .from('spin_wheel_entries')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(500),
    ]);

    return NextResponse.json({
      success: true,
      popupSettings: popupData,
      spinSettings: spinData,
      segments: segData || [],
      entries: entriesData || [],
    });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'Failed loading spin config' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { activePopupType, spinSettings, segments } = body;

    // 1. Update popup_settings active_popup_type (only one popup active at a time!)
    if (activePopupType && ['welcome', 'spin', 'none'].includes(activePopupType)) {
      await supabaseAdmin.from('popup_settings').upsert({
        id: 'default',
        active_popup_type: activePopupType,
        is_enabled: activePopupType === 'welcome',
        updated_at: new Date().toISOString(),
      });

      await supabaseAdmin.from('spin_wheel_settings').upsert({
        id: 'default',
        is_enabled: activePopupType === 'spin',
        updated_at: new Date().toISOString(),
      });
    }

    // 2. Update spin_wheel_settings if provided
    if (spinSettings && typeof spinSettings === 'object') {
      const { error: settingsErr } = await supabaseAdmin.from('spin_wheel_settings').upsert({
        id: 'default',
        is_enabled: activePopupType ? activePopupType === 'spin' : Boolean(spinSettings.is_enabled),
        delay_seconds: Math.max(0, Math.min(60, Number(spinSettings.delay_seconds ?? 2))),
        badge_text: String(spinSettings.badge_text || 'SPIN & WIN').slice(0, 40),
        brand_label: String(spinSettings.brand_label ?? "Imani's COLLECTION").slice(0, 60),
        show_brand_logo: spinSettings.show_brand_logo !== false,
        headline: String(spinSettings.headline || 'Spin & Win Exclusive Rewards!').slice(0, 120),
        subheadline: String(spinSettings.subheadline || '').slice(0, 240),
        hub_text: String(spinSettings.hub_text || 'SPIN').slice(0, 12),
        name_placeholder: String(spinSettings.name_placeholder || 'Your Full Name (e.g. Mrs. Imran)').slice(0, 80),
        email_placeholder: String(spinSettings.email_placeholder || 'Email Address (e.g. name@gmail.com)').slice(0, 80),
        phone_placeholder: String(spinSettings.phone_placeholder || '03XX XXXXXXX').slice(0, 40),
        button_text: String(spinSettings.button_text || 'Spin Now').slice(0, 40),
        footer_note: String(spinSettings.footer_note || '').slice(0, 160),
        congrats_title: String(spinSettings.congrats_title || 'Congratulations!').slice(0, 60),
        congrats_subtitle: String(spinSettings.congrats_subtitle || 'You won').slice(0, 60),
        redeem_button_text: String(spinSettings.redeem_button_text || 'Redeem & Shop Now').slice(0, 60),
        daily_limit_note: String(
          spinSettings.daily_limit_note || '1 Daily Free Spin Used • Come back tomorrow for another spin!'
        ).slice(0, 140),
        later_button_text: String(spinSettings.later_button_text || "I'll use it later").slice(0, 60),
        coupon_prefix: String(spinSettings.coupon_prefix || 'IMN')
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .slice(0, 6) || 'IMN',
        expiry_hours: Math.max(1, Math.min(720, Number(spinSettings.expiry_hours ?? 24))),
        max_spins_per_ip_per_day: Math.max(1, Math.min(50, Number(spinSettings.max_spins_per_ip_per_day ?? 3))),
        primary_color: String(spinSettings.primary_color || '#a63b7e'),
        secondary_color: String(spinSettings.secondary_color || '#4a1236'),
        accent_gold_color: String(spinSettings.accent_gold_color || '#f59e0b'),
        slice_light_color: String(spinSettings.slice_light_color || '#fff5f8'),
        updated_at: new Date().toISOString(),
      });
      if (settingsErr) throw settingsErr;
    }

    // 3. Sync spin_wheel_segments if provided
    if (Array.isArray(segments)) {
      const incomingIds = segments.map((s: any) => s.id).filter((id: any) => id && !String(id).startsWith('new-'));

      // Delete removed segments
      const { data: existingSegs } = await supabaseAdmin.from('spin_wheel_segments').select('id');
      const toDelete = (existingSegs || []).map((r: any) => r.id).filter((id: string) => !incomingIds.includes(id));

      if (toDelete.length > 0) {
        await supabaseAdmin.from('spin_wheel_segments').delete().in('id', toDelete);
      }

      // Upsert existing & insert new segments
      for (let i = 0; i < segments.length; i++) {
        const s = segments[i];
        const isZero = Boolean(s.is_zero_chance);
        const weight = isZero ? 0 : Math.max(0, Number(s.probability_weight ?? 0));

        const payload = {
          sort_order: i + 1,
          label: String(s.label || `Prize ${i + 1}`).slice(0, 32),
          win_title: String(s.win_title || s.label || `Prize ${i + 1}`).slice(0, 60),
          win_description: String(s.win_description || '').slice(0, 200),
          icon_type: String(s.icon_type || 'ticket'),
          reward_type: String(s.reward_type || 'fixed_amount'),
          discount_value: Math.max(0, Number(s.discount_value || 0)),
          min_spend: Math.max(0, Number(s.min_spend || 0)),
          max_discount: s.max_discount ? Number(s.max_discount) : null,
          probability_weight: weight,
          is_zero_chance: isZero,
          is_jackpot: Boolean(s.is_jackpot),
          slice_color: s.slice_color || null,
          text_color: s.text_color || null,
          is_active: s.is_active !== false,
          updated_at: new Date().toISOString(),
        };

        if (s.id && !String(s.id).startsWith('new-')) {
          await supabaseAdmin.from('spin_wheel_segments').update(payload).eq('id', s.id);
        } else {
          await supabaseAdmin.from('spin_wheel_segments').insert(payload);
        }
      }
    }

    invalidatePopupConfigCache();

    const { data: freshSegments } = await supabaseAdmin
      .from('spin_wheel_segments')
      .select('*')
      .order('sort_order', { ascending: true });

    return NextResponse.json({
      success: true,
      message: 'Popup & Spin Wheel settings saved to database!',
      segments: freshSegments || [],
    });
  } catch (err: any) {
    console.error('Error saving spin wheel settings:', err);
    return NextResponse.json({ success: false, message: err.message || 'Failed saving configuration' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ success: false, message: 'Unauthorized' }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    const all = searchParams.get('all');

    if (all === 'true') {
      await supabaseAdmin
        .from('spin_wheel_entries')
        .delete()
        .neq('id', '00000000-0000-0000-0000-000000000000');
      return NextResponse.json({ success: true, message: 'All spin leads deleted.' });
    }

    if (id) {
      await supabaseAdmin.from('spin_wheel_entries').delete().eq('id', id);
      return NextResponse.json({ success: true, message: 'Spin lead deleted.' });
    }

    return NextResponse.json({ success: false, message: 'Missing id or all=true' }, { status: 400 });
  } catch (err: any) {
    return NextResponse.json({ success: false, message: err.message || 'Delete failed' }, { status: 500 });
  }
}
