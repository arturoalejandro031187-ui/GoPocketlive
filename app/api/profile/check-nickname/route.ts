import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import {
    normalizeNicknameForStorage,
    validateNicknameFormat,
    isNicknameAvailable,
} from '@/lib/social/profileValidation';

export const dynamic = 'force-dynamic';

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const { data: { user } } = await supabaseAdminAuth().auth.getUser(token);
    return user;
}

/** GET ?nickname= — indica si el apodo normalizado está libre (o es el actual del usuario). */
export async function GET(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const raw = req.nextUrl.searchParams.get('nickname') ?? '';
        const normalized = normalizeNicknameForStorage(raw);

        if (!normalized) {
            return NextResponse.json({
                available: false,
                normalized: '',
                reason: 'empty' as const,
            });
        }

        const format = validateNicknameFormat(normalized);
        if (!format.ok) {
            return NextResponse.json({
                available: false,
                normalized,
                reason: 'invalid' as const,
                error: format.error,
            });
        }

        const admin = supabaseAdminAuth();
        const { data: me } = await admin.from('profiles').select('nickname').eq('id', user.id).maybeSingle();
        const myNorm = normalizeNicknameForStorage((me?.nickname as string | null) || '');
        if (normalized === myNorm) {
            return NextResponse.json({
                available: true,
                normalized,
                own: true,
                reason: 'own' as const,
            });
        }

        const free = await isNicknameAvailable(admin, normalized, user.id);
        return NextResponse.json({
            available: free,
            normalized,
            own: false,
            reason: free ? ('free' as const) : ('taken' as const),
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
