import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

const LIMIT_EACH = 8;

function escapeIlike(q: string): string {
    return q.replace(/[%_]/g, '\\$&').trim();
}

/**
 * Búsqueda pública unificada: personas, negocios, comunidades, canales.
 * GET ?q=texto (mín. 2 caracteres)
 */
export async function GET(req: NextRequest) {
    try {
        const raw = (new URL(req.url).searchParams.get('q') || '').trim();
        /** Las comas rompen el parser `.or()` de PostgREST (separan condiciones). */
        const escaped = escapeIlike(raw.replace(/,/g, ' '));
        if (escaped.length < 2) {
            return NextResponse.json({
                people: [],
                businesses: [],
                communities: [],
                channels: [],
            });
        }

        const like = `%${escaped}%`;
        const dbLive = supabaseAdminLive();
        const dbMain = supabaseAdmin();

        const orProfiles = `nickname.ilike.${like},full_name.ilike.${like}`;
        const orBiz = `name.ilike.${like},handle.ilike.${like}`;
        const orComm = `name.ilike.${like},description.ilike.${like}`;
        const orChan = `display_name.ilike.${like},slug.ilike.${like}`;

        const [peopleRes, peopleLiveRes, bizRes, commRes, chanRes] = await Promise.all([
            dbMain.from('profiles').select('id, full_name, nickname, avatar_url').or(orProfiles).limit(LIMIT_EACH),
            dbLive.from('profiles').select('id, full_name, nickname, avatar_url').or(orProfiles).limit(LIMIT_EACH),
            dbLive.from('business_profiles').select('id, name, handle, avatar_url, publication_paused').or(orBiz).limit(LIMIT_EACH),
            dbLive
                .from('communities')
                .select('id, name, description, cover_url, privacy')
                .eq('privacy', 'public')
                .or(orComm)
                .limit(LIMIT_EACH),
            dbLive.from('creator_channels').select('id, slug, display_name, avatar_url, publication_paused').or(orChan).limit(LIMIT_EACH),
        ]);

        if (peopleRes.error) console.error('[search/global] profiles (main)', peopleRes.error);
        if (peopleLiveRes.error) console.error('[search/global] profiles (live)', peopleLiveRes.error);
        if (bizRes.error) console.error('[search/global] business', bizRes.error);
        if (commRes.error) console.error('[search/global] communities', commRes.error);
        if (chanRes.error) console.error('[search/global] channels', chanRes.error);

        const peopleById = new Map<string, { id: string; full_name: string | null; nickname: string | null; avatar_url: string | null }>();
        for (const row of [...(peopleRes.data || []), ...(peopleLiveRes.data || [])]) {
            const p = row as {
                id: string;
                full_name: string | null;
                nickname: string | null;
                avatar_url: string | null;
            };
            if (p?.id && !peopleById.has(p.id)) peopleById.set(p.id, p);
        }

        const people = [...peopleById.values()].slice(0, LIMIT_EACH).map((p) => ({
            kind: 'person' as const,
            id: p.id,
            title: (p.full_name || p.nickname || 'Usuario').trim(),
            subtitle: p.nickname ? `@${String(p.nickname).replace(/^@+/, '')}` : null,
            avatar_url: p.avatar_url ?? null,
            href: `/perfil/${p.id}`,
        }));

        const businesses = (bizRes.data || [])
            .filter((b: { publication_paused?: boolean; handle?: string | null }) => !b.publication_paused && String(b.handle || '').trim())
            .map((b: { id: string; name: string | null; handle: string | null; avatar_url: string | null }) => {
                const h = String(b.handle || '').replace(/^@+/, '');
                return {
                    kind: 'business' as const,
                    id: b.id,
                    title: b.name || 'Negocio',
                    subtitle: h ? `@${h}` : null,
                    avatar_url: b.avatar_url ?? null,
                    href: `/negocio/${encodeURIComponent(h)}`,
                };
            });

        const communities = (commRes.data || []).map((c: { id: string; name: string | null; description: string | null; cover_url: string | null }) => ({
            kind: 'community' as const,
            id: c.id,
            title: c.name || 'Comunidad',
            subtitle: c.description ? String(c.description).slice(0, 96) : 'Comunidad pública',
            avatar_url: c.cover_url ?? null,
            href: `/comunidad/${c.id}`,
        }));

        const channels = (chanRes.data || [])
            .filter((ch: { publication_paused?: boolean }) => !ch.publication_paused)
            .map((ch: { id: string; slug: string; display_name: string | null; avatar_url: string | null }) => ({
                kind: 'channel' as const,
                id: ch.id,
                title: ch.display_name || ch.slug || 'Canal',
                subtitle: ch.slug ? `@${String(ch.slug).replace(/^@+/, '')}` : null,
                avatar_url: ch.avatar_url ?? null,
                href: `/canal/${encodeURIComponent(ch.id)}`,
            }));

        return NextResponse.json({
            people,
            businesses,
            communities,
            channels,
            query: raw,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        console.error('[search/global]', e);
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
