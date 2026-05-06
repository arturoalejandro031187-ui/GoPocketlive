import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { getUserIdFromBearer, normText, profileAvatarAbsoluteUrl } from '@/lib/gomart/server';
import { enrichGomartQuestionRowsWithSeller } from '@/lib/gomart/listingQuestions';
import { emitNotification } from '@/lib/notifications/emit';

export const dynamic = 'force-dynamic';

type ProfileRow = {
    id: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url: string | null;
};

function displayName(p: ProfileRow | undefined): string {
    if (!p) return 'Usuario';
    return (p.nickname || p.full_name || 'Usuario').trim() || 'Usuario';
}

export async function GET(_req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const db = supabaseAdminLive();

    const { data: listing } = await db.from('gomart_listings').select('seller_id').eq('id', id).maybeSingle();
    const sellerId = listing ? String((listing as { seller_id: string }).seller_id) : '';
    let sellerRow: ProfileRow | null = null;
    if (sellerId) {
        const { data: sp } = await db
            .from('profiles')
            .select('id,nickname,full_name,avatar_url')
            .eq('id', sellerId)
            .maybeSingle();
        sellerRow = (sp as ProfileRow | null) || null;
    }

    const { data, error } = await db
        .from('gomart_listing_questions')
        .select('id,listing_id,user_id,body,created_at,answer_body,answer_created_at')
        .eq('listing_id', id)
        .order('created_at', { ascending: true });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    const rows = data || [];
    const questions = await enrichGomartQuestionRowsWithSeller(db, rows as Record<string, unknown>[], sellerRow);
    return NextResponse.json({ questions });
}

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
    const { id } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const db = supabaseAdminLive();
    const body = await req.json().catch(() => ({}));
    const text = normText(body.body, 500);
    if (text.length < 2) return NextResponse.json({ error: 'Escribe una pregunta valida.' }, { status: 400 });

    const { data: listing, error: le } = await db
        .from('gomart_listings')
        .select('seller_id,title')
        .eq('id', id)
        .maybeSingle();
    if (le || !listing) return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });
    const sellerId = String((listing as { seller_id: string }).seller_id);
    if (sellerId === userId) {
        return NextResponse.json({ error: 'No puedes preguntarte a ti mismo en tu propio anuncio.' }, { status: 400 });
    }

    const { data, error } = await db
        .from('gomart_listing_questions')
        .insert({ listing_id: id, user_id: userId, body: text })
        .select('id,listing_id,user_id,body,created_at,answer_body,answer_created_at')
        .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const { data: asker } = await db
        .from('profiles')
        .select('id,nickname,full_name,avatar_url')
        .eq('id', userId)
        .maybeSingle();
    const askerRow = (asker as ProfileRow | null) || undefined;
    const askerName = displayName(askerRow);
    const askerAvatar = profileAvatarAbsoluteUrl(askerRow?.avatar_url ?? null);
    const bodyPreview = text.length > 200 ? `${text.slice(0, 200)}…` : text;
    await emitNotification({
        kind: 'gomart_listing_question',
        recipientId: sellerId,
        title: 'Nueva pregunta en GoMart',
        /** El centro de notificaciones muestra actor_name + título; el cuerpo solo el texto de la pregunta. */
        body: bodyPreview,
        linkTo: `/gomart/${id}#preguntas`,
        data: {
            listing_id: id,
            question_id: (data as { id: string }).id,
            actor_name: askerName,
            ...(askerAvatar ? { actor_avatar: askerAvatar } : {}),
        },
    });

    const { data: sellerProf } = await db
        .from('profiles')
        .select('id,nickname,full_name,avatar_url')
        .eq('id', sellerId)
        .maybeSingle();
    const sellerRow = (sellerProf as ProfileRow | null) || null;
    const [enriched] = await enrichGomartQuestionRowsWithSeller(db, [data as Record<string, unknown>], sellerRow);
    return NextResponse.json({ question: enriched }, { status: 201 });
}
