import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { normalizeHexOrDefault } from '@/lib/admin/adminThemePalette';

const KEY = 'admin_primary_hex';

export async function GET() {
    try {
        const admin = supabaseLiveDataAdmin();
        const { data } = await admin.from('platform_settings').select('value').eq('key', KEY).maybeSingle();
        const hex = normalizeHexOrDefault((data as { value?: { hex?: string } } | null)?.value?.hex);
        return NextResponse.json({ ok: true, hex });
    } catch {
        return NextResponse.json({ ok: true, hex: normalizeHexOrDefault(null) });
    }
}
