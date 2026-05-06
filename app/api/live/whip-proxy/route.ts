import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';

export const dynamic = 'force-dynamic';

type ProxyBody = {
  url?: string;
  sdp?: string;
  livekit_token?: string;
};

function isAllowedWhipUrl(input: string): boolean {
  try {
    const u = new URL(input);
    if (u.protocol !== 'https:') return false;
    if (u.hostname !== 'livekit.gopocket.com.mx') return false;
    return u.pathname.startsWith('/whip');
  } catch {
    return false;
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAuth(req);

    const body = (await req.json().catch(() => ({}))) as ProxyBody;
    const url = (body.url || '').trim();
    const sdp = body.sdp || '';
    const livekitToken = (body.livekit_token || '').trim();

    if (!url || !isAllowedWhipUrl(url)) {
      return NextResponse.json({ ok: false, detail: 'URL WHIP invalida' }, { status: 400 });
    }
    if (!sdp.trim()) {
      return NextResponse.json({ ok: false, detail: 'SDP vacio' }, { status: 400 });
    }
    if (!livekitToken) {
      return NextResponse.json({ ok: false, detail: 'Token WHIP faltante' }, { status: 400 });
    }

    const upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/sdp',
        Authorization: `Bearer ${livekitToken}`,
      },
      body: sdp,
      cache: 'no-store',
    });

    const text = await upstream.text().catch(() => '');
    if (!upstream.ok) {
      return NextResponse.json(
        { ok: false, status: upstream.status, detail: text || 'WHIP upstream error' },
        { status: 200 },
      );
    }

    return NextResponse.json({
      ok: true,
      status: upstream.status,
      sdp: text,
      location: upstream.headers.get('location') || null,
    });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, detail: err?.message || 'Error interno en whip-proxy' },
      { status: 500 },
    );
  }
}
