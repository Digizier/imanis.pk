import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import {
  getPakistanDateString,
  getSecondsUntilPakistanMidnight,
  validateSpinLeadInput,
  pickWeightedSegment,
  generateSpinPrizeCode,
  sha256Hex,
} from '@/lib/spinWheel/validation';
import { getCachedPopupAndSpinConfig } from '@/lib/spinWheel/serverCache';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const validation = validateSpinLeadInput({
      name: body?.name,
      email: body?.email,
      phone: body?.phone,
    });

    if (!validation.valid || !validation.normalized) {
      return NextResponse.json(
        { success: false, message: validation.error || 'Please provide valid genuine details.' },
        { status: 400 }
      );
    }

    const { name, email, phone, phoneNormalized } = validation.normalized;

    // Fetch live popup + spin wheel configuration directly from DB (never stale odds!)
    const bundle = await getCachedPopupAndSpinConfig(true);
    const activeMode = bundle.popupSettings?.active_popup_type;
    if (activeMode !== 'spin') {
      return NextResponse.json(
        { success: false, message: 'Spin & Win promotion is currently not active.' },
        { status: 403 }
      );
    }

    const spinSettings = bundle.spinSettings;
    const allActiveSegments = (bundle.segments || []).filter((s: any) => s.is_active !== false);

    if (allActiveSegments.length < 2) {
      return NextResponse.json(
        { success: false, message: 'Spin wheel segments are not configured yet.' },
        { status: 500 }
      );
    }

    const todayPKT = getPakistanDateString();
    const midnightTtl = getSecondsUntilPakistanMidnight();

    // Check HttpOnly visitor cookie & client IP hash
    const existingVid = req.cookies.get('imanis_spin_vid')?.value;
    const visitorId = existingVid || crypto.randomUUID();
    const forwardedFor = req.headers.get('x-forwarded-for') || req.headers.get('cf-connecting-ip') || 'unknown';
    const clientIp = forwardedFor.split(',')[0].trim();
    const ipHash = await sha256Hex(`${clientIp}|imanis-spin-salt-2026`);

    // 1. Strict DB Check: Already spun today by Email, Phone, or Visitor ID
    const orFilters = [`email.eq.${email}`, `phone_normalized.eq.${phoneNormalized}`];
    if (existingVid) {
      orFilters.push(`visitor_id.eq.${existingVid}`);
    }

    const { data: existingMatch } = await supabaseAdmin
      .from('spin_wheel_entries')
      .select('id, email, phone_normalized, visitor_id')
      .eq('spin_date', todayPKT)
      .or(orFilters.join(','))
      .limit(1)
      .maybeSingle();

    if (existingMatch) {
      let msg = 'You have already used your 1 free spin for today! Come back tomorrow for another chance.';
      if (existingMatch.email === email) {
        msg = 'This email has already claimed today’s 1 free spin! Come back tomorrow.';
      } else if (existingMatch.phone_normalized === phoneNormalized) {
        msg = 'This mobile number has already claimed today’s 1 free spin! Come back tomorrow.';
      }
      const res = NextResponse.json({ success: false, message: msg, alreadySpunToday: true }, { status: 429 });
      res.cookies.set('imanis_spin_done_date', todayPKT, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: midnightTtl,
      });
      res.cookies.set('imanis_popup_seen_date', todayPKT, {
        httpOnly: true,
        sameSite: 'lax',
        path: '/',
        maxAge: midnightTtl,
      });
      return res;
    }

    // 2. IP Abuse Rate-Limit Check (prevents incognito / random-number farming from same IP)
    const maxIpSpins = Math.max(1, Number(spinSettings?.max_spins_per_ip_per_day ?? 3));
    if (clientIp !== 'unknown') {
      const { count: ipCount } = await supabaseAdmin
        .from('spin_wheel_entries')
        .select('id', { count: 'exact', head: true })
        .eq('spin_date', todayPKT)
        .eq('ip_hash', ipHash);

      if ((ipCount || 0) >= maxIpSpins) {
        return NextResponse.json(
          {
            success: false,
            message: 'Daily spin limit reached for today from your network. Please come back tomorrow!',
            alreadySpunToday: true,
          },
          { status: 429 }
        );
      }
    }

    // 3. Server-Side Weighted Random Draw (STRICTLY ignores any 0% / is_zero_chance segments!)
    const winner = pickWeightedSegment(allActiveSegments);
    if (!winner) {
      return NextResponse.json(
        { success: false, message: 'No eligible prize segments are currently enabled on the wheel.' },
        { status: 500 }
      );
    }

    const winningIndex = allActiveSegments.findIndex((s: any) => s.id === winner.id);

    // 4. Generate Real Single-Use Expiring Coupon in Supabase `coupons` table
    const expiryHours = Math.max(1, Number(spinSettings?.expiry_hours ?? 24));
    const expiresAt = new Date(Date.now() + expiryHours * 60 * 60 * 1000).toISOString();

    let couponCode = generateSpinPrizeCode(spinSettings?.coupon_prefix || 'IMN');
    // Ensure uniqueness retry once if collision occurs
    const { data: existingCode } = await supabaseAdmin
      .from('coupons')
      .select('id')
      .eq('code', couponCode)
      .maybeSingle();
    if (existingCode) {
      couponCode = generateSpinPrizeCode(spinSettings?.coupon_prefix || 'IMN');
    }

    const rewardType = winner.reward_type || 'fixed_amount';
    const discountValue = Number(winner.discount_value || 0);
    const minSpend = Number(winner.min_spend || 0);

    const { error: couponErr } = await supabaseAdmin.from('coupons').insert({
      code: couponCode,
      discount_type: rewardType,
      discount_value: discountValue,
      min_spend: minSpend,
      max_discount: winner.max_discount ? Number(winner.max_discount) : null,
      usage_limit: 1,
      used_count: 0,
      times_used: 0,
      is_active: true,
      is_public: false, // Private prize code
      valid_until: expiresAt,
      expires_at: expiresAt,
      gift_label: rewardType === 'free_gift' ? winner.win_title || winner.label : null,
      description: `Spin & Win Prize: ${winner.win_title || winner.label} (${name})`,
    });

    if (couponErr) {
      console.error('Failed creating prize coupon:', couponErr);
      return NextResponse.json(
        { success: false, message: 'Unable to generate your prize code right now. Please try again.' },
        { status: 500 }
      );
    }

    // 5. Record Spin Lead in `spin_wheel_entries` & sync into `newsletter_subscribers`
    const { error: entryErr } = await supabaseAdmin.from('spin_wheel_entries').insert({
      spin_date: todayPKT,
      customer_name: name,
      email,
      phone,
      phone_normalized: phoneNormalized,
      visitor_id: visitorId,
      ip_hash: ipHash,
      segment_id: winner.id,
      prize_label: winner.label,
      reward_type: rewardType,
      coupon_code: couponCode,
      coupon_expires_at: expiresAt,
      user_agent: (req.headers.get('user-agent') || '').slice(0, 250),
    });

    if (entryErr) {
      console.error('Failed recording spin entry:', entryErr);
    }

    // Best-effort sync to newsletter_subscribers for unified marketing list
    try {
      await supabaseAdmin.from('newsletter_subscribers').upsert(
        [
          {
            email,
            whatsapp_number: phone,
            source: 'spin_wheel',
          },
        ],
        { onConflict: 'email' }
      );
    } catch {
      // Ignore optional newsletter sync error
    }

    const res = NextResponse.json({
      success: true,
      winningSegmentId: winner.id,
      segmentIndex: winningIndex,
      totalSegments: allActiveSegments.length,
      prize: {
        label: winner.label,
        winTitle: winner.win_title || winner.label,
        winDescription: winner.win_description,
        iconType: winner.icon_type || 'ticket',
        rewardType,
        discountValue,
        minSpend,
        couponCode,
        expiresAt,
        isJackpot: Boolean(winner.is_jackpot),
      },
    });

    // Lock browser for rest of PKT day
    res.cookies.set('imanis_spin_vid', visitorId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 90, // 90 days
    });
    res.cookies.set('imanis_spin_done_date', todayPKT, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: midnightTtl,
    });
    res.cookies.set('imanis_popup_seen_date', todayPKT, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: midnightTtl,
    });

    return res;
  } catch (err: any) {
    console.error('Error in POST /api/spin-wheel/spin:', err);
    return NextResponse.json(
      { success: false, message: 'Something went wrong while spinning. Please try again.' },
      { status: 500 }
    );
  }
}
