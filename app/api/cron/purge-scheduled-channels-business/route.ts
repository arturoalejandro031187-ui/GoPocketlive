import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { purgeBusinessProfileCompletely, purgeCreatorChannelCompletely } from '@/lib/purge/scheduledDeletionPurge';

export const dynamic = 'force-dynamic';

/**
 * Ejecuta borrados programados (7 días): purga R2 y elimina filas de canal o perfil de empresa.
 */
export async function GET(req: Request) {
    const cronSecret = process.env['CRON_SECRET'] || '';
    if (cronSecret) {
        const expectedBearer = `Bearer ${cronSecret.replace(/\r?\n|\r/g, '').trim()}`;
        const authHeader = req.headers.get('authorization') || '';
        if (authHeader !== expectedBearer) {
            return new NextResponse('Unauthorized', { status: 401 });
        }
    }

    const admin = supabaseLiveDataAdmin();
    const nowIso = new Date().toISOString();

    const out: { channels: string[]; businesses: string[]; errors: string[] } = {
        channels: [],
        businesses: [],
        errors: [],
    };

    const { data: dueChannels, error: chErr } = await admin
        .from('creator_channels')
        .select('id')
        .not('deletion_scheduled_at', 'is', null)
        .lte('deletion_scheduled_at', nowIso);

    if (chErr) {
        out.errors.push(`list channels: ${chErr.message}`);
    } else {
        for (const row of dueChannels || []) {
            const id = String((row as { id: string }).id);
            const r = await purgeCreatorChannelCompletely(admin, id);
            if (r.ok) out.channels.push(id);
            else out.errors.push(`channel ${id}: ${r.error || 'unknown'}`);
        }
    }

    const { data: dueBiz, error: bizErr } = await admin
        .from('business_profiles')
        .select('id')
        .not('deletion_scheduled_at', 'is', null)
        .lte('deletion_scheduled_at', nowIso);

    if (bizErr) {
        out.errors.push(`list business: ${bizErr.message}`);
    } else {
        for (const row of dueBiz || []) {
            const id = String((row as { id: string }).id);
            const r = await purgeBusinessProfileCompletely(admin, id);
            if (r.ok) out.businesses.push(id);
            else out.errors.push(`business ${id}: ${r.error || 'unknown'}`);
        }
    }

    return NextResponse.json({ ok: out.errors.length === 0, ...out });
}
