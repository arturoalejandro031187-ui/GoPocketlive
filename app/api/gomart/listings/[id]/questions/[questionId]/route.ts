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

function sellerDisplayName(p: ProfileRow | undefined): string {
    if (!p) return 'El vendedor';
    return (p.nickname || p.full_name || 'El vendedor').trim() || 'El vendedor';
}

export async function PATCH(req: NextRequest, props: { params: Promise<{ id: string; questionId: string }> }) {
    const { id, questionId } = await props.params;
    const userId = await getUserIdFromBearer(req.headers.get('authorization'));
    if (!userId) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
    const db = supabaseAdminLive();

    const { data: listing, error: le } = await db
        .from('gomart_listings')
        .select('seller_id,title')
        .eq('id', id)
        .maybeSingle();
    if (le || !listing) return NextResponse.json({ error: 'Anuncio no encontrado.' }, { status: 404 });
    if (String((listing as { seller_id: string }).seller_id) !== userId) {
        return NextResponse.json({ error: 'Solo el vendedor puede responder.' }, { status: 403 });
    }

    const { data: qrow, error: qe } = await db
        .from('gomart_listing_questions')
        .select('id,user_id,body,answer_body')
        .eq('id', questionId)
        .eq('listing_id', id)
        .maybeSingle();
    if (qe || !qrow) return NextResponse.json({ error: 'Pregunta no encontrada.' }, { status: 404 });

    const body = await req.json().catch(() => ({}));
    const answer = normText(body.answer, 2000);
    if (answer.length < 1) return NextResponse.json({ error: 'Escribe una respuesta.' }, { status: 400 });

    const askerId = String((qrow as { user_id: string }).user_id);
    const prevAnswer = (qrow as { answer_body?: string | null }).answer_body;

    const { data: updated, error: ue } = await db
        .from('gomart_listing_questions')
        .update({
            answer_body: answer,
            answer_created_at: new Date().toISOString(),
        })
        .eq('id', questionId)
        .eq('listing_id', id)
        .select('id,listing_id,user_id,body,created_at,answer_body,answer_created_at')
        .single();
    if (ue || !updated) return NextResponse.json({ error: ue?.message || 'No se pudo guardar.' }, { status: 500 });

    const hadAnswer = String(prevAnswer ?? '').trim().length > 0;
    if (askerId !== userId && !hadAnswer) {
        const titleShort = normText((listing as { title?: string }).title, 60);
        const { data: sellerProf } = await db
            .from('profiles')
            .select('id,nickname,full_name,avatar_url')
            .eq('id', userId)
            .maybeSingle();
        const sellerRow = (sellerProf as ProfileRow | null) || undefined;
        const sellerName = sellerDisplayName(sellerRow);
        const sellerAvatar = profileAvatarAbsoluteUrl(sellerRow?.avatar_url ?? null);
        const ansPreview = answer.length > 200 ? `${answer.slice(0, 200)}…` : answer;
        await emitNotification({
            kind: 'gomart_listing_answer',
            recipientId: askerId,
            /** Incluye nombre en el título por si `data` no llega a la UI; el panel también usa actor_name + foto. */
            title: `${sellerName} respondió en GoMart`,
            body: `Sobre “${titleShort}”: ${ansPreview}`,
            linkTo: `/gomart/${id}#preguntas`,
            data: {
                listing_id: id,
                question_id: questionId,
                actor_name: sellerName,
                ...(sellerAvatar ? { actor_avatar: sellerAvatar } : {}),
            },
        });
    }

    const { data: sellerProf } = await db
        .from('profiles')
        .select('id,nickname,full_name,avatar_url')
        .eq('id', userId)
        .maybeSingle();
    const sellerRow = (sellerProf as ProfileRow | null) || null;
    const [enriched] = await enrichGomartQuestionRowsWithSeller(db, [updated as Record<string, unknown>], sellerRow);
    return NextResponse.json({ question: enriched });
}
