import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { parseTaxRatesFromJsonb } from '@/lib/creator/taxRates';

export const dynamic = 'force-dynamic';

/** Tasas públicas (solo lectura) para mostrar en “Mi perfil” */
export async function GET() {
    try {
        const admin = supabaseLiveDataAdmin();
        const { data } = await admin.from('platform_settings').select('value').eq('key', 'creator_tax_rates').maybeSingle();
        const rates = parseTaxRatesFromJsonb((data as { value?: unknown } | null)?.value);
        return NextResponse.json({ ok: true, rates });
    } catch {
        return NextResponse.json({ ok: true, rates: parseTaxRatesFromJsonb(null) });
    }
}
