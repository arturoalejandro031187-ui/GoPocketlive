import { NextRequest, NextResponse } from 'next/server';
import { requireAdminForLiveData } from '@/lib/auth/middleware';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';
import { mergeLiveAuthProfiles } from '@/lib/creator/mergeProfileRows';

export const dynamic = 'force-dynamic';

/** Campos expuestos al panel (el cliente no recibe otras columnas de `profiles`). */
const EXPORT_FIELDS = [
    'id',
    'full_name',
    'first_name',
    'last_name',
    'nickname',
    'avatar_url',
    'phone',
    'birth_date',
    'bank_name',
    'clabe',
    'bank_holder_name',
    'rfc',
    'ine_front_url',
    'ine_back_url',
    'creator_application_status',
    'creator_application_submitted_at',
    'creator_application_admin_note',
    'profile_verified_at',
    'content_creator_badge_at',
] as const;

function pickExportedProfile(row: Record<string, unknown>) {
    const o: Record<string, unknown> = {};
    for (const k of EXPORT_FIELDS) o[k] = row[k] ?? null;
    return o;
}

export async function GET(req: NextRequest) {
    try {
        await requireAdminForLiveData(req, { staffMenuKey: 'admin_verificaciones' });
        const { searchParams } = new URL(req.url);
        const status = (searchParams.get('status') || 'pending').toLowerCase();
        const q = searchParams.get('q')?.trim() || '';

        const live = supabaseAdminLive();
        // `select('*')` evita error si Live aún no tiene columnas nuevas (p. ej. phone); EXPORT_FIELDS acota la respuesta.
        let query = live.from('profiles').select('*').order('creator_application_submitted_at', { ascending: false }).limit(80);

        if (status === 'pending') {
            query = query.eq('creator_application_status', 'pending');
        } else if (status === 'rejected') {
            query = query.eq('creator_application_status', 'rejected');
        } else if (status === 'approved') {
            query = query.eq('creator_application_status', 'approved');
        } else if (status === 'all') {
            query = query.not('creator_application_status', 'eq', 'none');
        }

        const { data: rows, error } = await query;
        if (error) return NextResponse.json({ error: error.message }, { status: 500 });

        const liveRows = rows || [];
        const ids = liveRows.map((r) => (r as { id?: string }).id).filter((id): id is string => Boolean(id));

        const authById = new Map<string, Record<string, unknown>>();
        if (ids.length > 0) {
            const authAd = supabaseAdminAuth();
            const { data: authRows, error: authErr } = await authAd.from('profiles').select('*').in('id', ids);
            if (authErr) {
                console.warn('[admin/creator-applications] auth batch:', authErr.message);
            } else {
                for (const row of authRows || []) {
                    const id = (row as { id: string }).id;
                    if (id) authById.set(id, row as Record<string, unknown>);
                }
            }
        }

        let list = liveRows.map((liveRow) => {
            const lr = liveRow as Record<string, unknown>;
            const id = String(lr.id || '');
            const merged = mergeLiveAuthProfiles(lr, id ? authById.get(id) : undefined);
            const picked = pickExportedProfile(merged);
            // La lista y filtros salen de Live; el estado de solicitud / badges debe coincidir con Live.
            picked.creator_application_status = lr.creator_application_status ?? picked.creator_application_status;
            picked.creator_application_submitted_at = lr.creator_application_submitted_at ?? picked.creator_application_submitted_at;
            picked.creator_application_admin_note = lr.creator_application_admin_note ?? picked.creator_application_admin_note;
            picked.profile_verified_at = lr.profile_verified_at ?? picked.profile_verified_at;
            picked.content_creator_badge_at = lr.content_creator_badge_at ?? picked.content_creator_badge_at;
            return picked;
        });
        if (q) {
            const ql = q.toLowerCase();
            list = list.filter(
                (r: any) =>
                    String(r.nickname || '')
                        .toLowerCase()
                        .includes(ql) ||
                    String(r.full_name || '')
                        .toLowerCase()
                        .includes(ql) ||
                    String(r.id || '').toLowerCase() === ql
            );
        }

        return NextResponse.json({ ok: true, profiles: list });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}

/** POST { userId, action, note? } */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAdminForLiveData(req, { staffMenuKey: 'admin_verificaciones' });
        const body = await req.json().catch(() => ({}));
        const userId = String(body.userId || '').trim();
        const action = String(body.action || '').trim();
        const note = typeof body.note === 'string' ? body.note.slice(0, 2000) : null;

        if (!userId) return NextResponse.json({ error: 'userId requerido' }, { status: 400 });

        const live = supabaseAdminLive();
        const authAd = supabaseAdminAuth();
        const now = new Date().toISOString();

        const patch: Record<string, unknown> = { updated_at: now };

        switch (action) {
            case 'approve_creator':
                patch.creator_application_status = 'approved';
                patch.content_creator_badge_at = now;
                patch.content_creator_badge_by = auth.userId;
                patch.creator_application_admin_note = note;
                break;
            case 'reject_creator':
                patch.creator_application_status = 'rejected';
                patch.creator_application_admin_note = note;
                patch.content_creator_badge_at = null;
                patch.content_creator_badge_by = null;
                break;
            case 'set_verified':
                patch.profile_verified_at = now;
                patch.profile_verified_by = auth.userId;
                break;
            case 'clear_verified':
                patch.profile_verified_at = null;
                patch.profile_verified_by = null;
                break;
            case 'clear_creator_badge':
                patch.content_creator_badge_at = null;
                patch.content_creator_badge_by = null;
                break;
            case 'reset_application':
                patch.creator_application_status = 'none';
                patch.creator_application_submitted_at = null;
                patch.creator_application_admin_note = note;
                break;
            default:
                return NextResponse.json({ error: 'action inválida' }, { status: 400 });
        }

        const { error: e1 } = await authAd.from('profiles').update(patch).eq('id', userId);
        if (e1) console.warn('[admin/creator-applications] auth mirror:', e1.message);
        const { error: e2 } = await live.from('profiles').update(patch).eq('id', userId);
        if (e2) return NextResponse.json({ error: e2.message }, { status: 500 });

        return NextResponse.json({ ok: true });
    } catch (e: any) {
        const status = e?.name === 'ForbiddenError' ? 403 : e?.name === 'UnauthorizedError' ? 401 : 500;
        return NextResponse.json({ error: e.message || 'Error' }, { status });
    }
}
