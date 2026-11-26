import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    const { code } = await req.json();
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) {
      return NextResponse.json({ ok: false }, { status: 400 });
    }

    const { data: coupon } = await supabaseAdmin
      .from('coupons')
      .select('id, used_count, times_used, usage_limit')
      .eq('code', cleanCode)
      .maybeSingle();

    if (!coupon) {
      return NextResponse.json({ ok: false }, { status: 404 });
    }

    const nextCount = Math.max(Number(coupon.used_count || 0), Number(coupon.times_used || 0)) + 1;
    const shouldDeactivate = Boolean(coupon.usage_limit && coupon.usage_limit > 0 && nextCount >= coupon.usage_limit);

    await supabaseAdmin
      .from('coupons')
      .update({
        used_count: nextCount,
        times_used: nextCount,
        ...(shouldDeactivate ? { is_active: false } : {}),
      })
      .eq('id', coupon.id);

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
