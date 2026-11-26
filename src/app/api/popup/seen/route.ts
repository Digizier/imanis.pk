import { NextResponse } from 'next/server';
import { getPakistanDateString, getSecondsUntilPakistanMidnight } from '@/lib/spinWheel/validation';

export const dynamic = 'force-dynamic';

export async function POST() {
  const todayPKT = getPakistanDateString();
  const maxAge = getSecondsUntilPakistanMidnight();

  const res = NextResponse.json({ ok: true, date: todayPKT });
  res.cookies.set('imanis_popup_seen_date', todayPKT, {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge,
  });

  return res;
}
