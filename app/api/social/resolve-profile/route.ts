import { NextRequest, NextResponse } from 'next/server';
import { resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';

export const dynamic = 'force-dynamic';

/** GET — resuelve perfil por UUID o alias (nickname/slug); la UI canónica usa solo UUID en /perfil/:id */
export async function GET(req: NextRequest) {
    const slug = req.nextUrl.searchParams.get('slug') || '';
    if (!slug.trim()) {
        return NextResponse.json({ profile: null, error: 'slug requerido' }, { status: 400 });
    }
    try {
        const profile = await resolvePublicProfileBySlug(slug);
        return NextResponse.json({ profile, resolver_version: '2026-04-09-priority-auth-legacy-live-v2' });
    } catch (e: any) {
        return NextResponse.json({ profile: null, error: e?.message || 'Error' }, { status: 500 });
    }
}
