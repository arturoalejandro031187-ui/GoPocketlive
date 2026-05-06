import type { SupabaseClient } from '@supabase/supabase-js';
import { profileAvatarAbsoluteUrl } from '@/lib/gomart/server';

type ProfileRow = {
    id: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url: string | null;
};

export type GomartQuestionPublicProfile = {
    id: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url: string | null;
};

function toPublicProfile(p: ProfileRow | null | undefined): GomartQuestionPublicProfile | null {
    if (!p) return null;
    const abs = profileAvatarAbsoluteUrl(p.avatar_url ?? undefined);
    return {
        id: p.id,
        nickname: p.nickname,
        full_name: p.full_name,
        avatar_url: abs ?? null,
    };
}

/**
 * Perfil del que pregunta (`profiles`) + perfil del vendedor en respuestas (`answer_profiles`) cuando hay texto de respuesta.
 */
export async function enrichGomartQuestionRowsWithSeller(
    db: SupabaseClient,
    rows: Array<Record<string, unknown>>,
    listingSeller: ProfileRow | null,
): Promise<
    Array<
        Record<string, unknown> & {
            profiles: GomartQuestionPublicProfile | null;
            answer_profiles: GomartQuestionPublicProfile | null;
        }
    >
> {
    const ids = [...new Set(rows.map((r) => String(r.user_id || '')).filter(Boolean))];
    const map = new Map<string, ProfileRow>();
    if (ids.length > 0) {
        const { data: profs } = await db.from('profiles').select('id,nickname,full_name,avatar_url').in('id', ids);
        for (const p of (profs || []) as ProfileRow[]) map.set(p.id, p);
    }
    const sellerPub = toPublicProfile(listingSeller);
    return rows.map((r) => {
        const asker = map.get(String(r.user_id)) ?? null;
        const hasAnswer = String((r as { answer_body?: string | null }).answer_body ?? '').trim().length > 0;
        return {
            ...r,
            profiles: toPublicProfile(asker),
            answer_profiles: hasAnswer ? sellerPub : null,
        };
    });
}
