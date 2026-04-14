import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { fetchLinkPreviewForUrl } from '@/lib/link-preview/fetchLinkPreview';

export const dynamic = 'force-dynamic';

/** GET ?url= — requiere sesión; mitigación SSRF en el fetcher. */
export async function GET(req: NextRequest) {
    const authHeader = req.headers.get('authorization');
    const token = authHeader?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const adminAuth = supabaseAdminAuth();
    const {
        data: { user },
        error: authErr,
    } = await adminAuth.auth.getUser(token);
    if (authErr || !user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const { searchParams } = new URL(req.url);
    const raw = searchParams.get('url') || searchParams.get('u') || '';
    if (!raw.trim()) return NextResponse.json({ error: 'Falta url' }, { status: 400 });

    try {
        const preview = await fetchLinkPreviewForUrl(raw.trim());
        return NextResponse.json({ preview });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ preview: null, error: msg }, { status: 200 });
    }
}
