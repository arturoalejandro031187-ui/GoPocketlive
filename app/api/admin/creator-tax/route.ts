import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { parseTaxRatesFromJsonb } from '@/lib/creator/taxRates';

export const dynamic = 'force-dynamic';

const KEY = 'creator_tax_rates';

export async function GET(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_verificaciones' });
        const admin = supabaseLiveDataAdmin();
        const { data } = await admin.from('platform_settings').select('value').eq('key', KEY).maybeSingle();
        const rates = parseTaxRatesFromJsonb((data as { value?: unknown } | null)?.value);
        return NextResponse.json({ ok: true, rates });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}

export async function PUT(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_verificaciones' });
        const body = await req.json().catch(() => ({}));
        const base = parseTaxRatesFromJsonb(body);
        const clamp = (n: number) => Math.min(100, Math.max(0, n));
        const rates = {
            iva_no_rfc: clamp(Number(body.iva_no_rfc ?? base.iva_no_rfc)),
            isr_no_rfc: clamp(Number(body.isr_no_rfc ?? base.isr_no_rfc)),
            iva_with_rfc: clamp(Number(body.iva_with_rfc ?? base.iva_with_rfc)),
            isr_with_rfc: clamp(Number(body.isr_with_rfc ?? base.isr_with_rfc)),
        };

        const admin = supabaseLiveDataAdmin();
        await admin
            .from('platform_settings')
            .upsert({ key: KEY, value: rates, updated_at: new Date().toISOString() }, { onConflict: 'key' });

        return NextResponse.json({ ok: true, rates });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}
