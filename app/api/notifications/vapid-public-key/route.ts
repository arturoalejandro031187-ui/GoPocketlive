import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/** Clave pública VAPID para `pushManager.subscribe` (no sensible). */
export async function GET() {
  const key = (process.env.VAPID_PUBLIC_KEY || '').trim();
  if (!key) {
    return NextResponse.json({ ok: false, publicKey: null, message: 'VAPID no configurado' });
  }
  return NextResponse.json({ ok: true, publicKey: key });
}
