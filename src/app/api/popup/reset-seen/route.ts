import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set('imanis_popup_seen_date', '', { path: '/', maxAge: 0 });
  res.cookies.set('imanis_spin_done_date', '', { path: '/', maxAge: 0 });
  return res;
}
