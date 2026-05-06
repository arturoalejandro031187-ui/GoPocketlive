'use client';

import { FormEvent, useEffect, useMemo, useRef, useState, use } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import type { GomartListing, GomartSellerInfo } from '@/lib/gomart/client';
import { Heart, Share2, MessageCircle, Eye } from 'lucide-react';
import { PublishMoreCta } from '@/components/gomart/PublishMoreCta';

type QuestionProfile = {
    id?: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url: string | null;
} | null;

export type GomartQuestionRow = {
    id: string;
    user_id: string;
    body: string;
    created_at: string;
    answer_body?: string | null;
    answer_created_at?: string | null;
    profiles: QuestionProfile;
    /** Perfil del vendedor cuando hay respuesta (misma forma que `profiles` del comprador). */
    answer_profiles?: QuestionProfile;
};

function askerDisplayName(q: GomartQuestionRow): string {
    const p = q.profiles;
    return (p?.nickname || p?.full_name || 'Comprador').trim() || 'Comprador';
}

function answerAuthorDisplayName(q: GomartQuestionRow, listingSeller: GomartSellerInfo | null): string {
    const p = q.answer_profiles;
    if (p) return (p.nickname || p.full_name || 'Vendedor').trim() || 'Vendedor';
    if (listingSeller?.display_name) return listingSeller.display_name.trim() || 'Vendedor';
    return 'Vendedor';
}

function answerAuthorAvatar(q: GomartQuestionRow, listingSeller: GomartSellerInfo | null): string | null {
    return q.answer_profiles?.avatar_url ?? listingSeller?.avatar_url ?? null;
}

/** Usuario cuya respuesta se muestra (siempre el vendedor del anuncio). */
function answerAuthorUserId(q: GomartQuestionRow, listingSeller: GomartSellerInfo | null, listingSellerId: string): string {
    return q.answer_profiles?.id || listingSeller?.id || listingSellerId;
}

function formatMemberSinceEs(iso: string | null): string | null {
    if (!iso) return null;
    try {
        const d = new Date(iso);
        if (Number.isNaN(d.getTime())) return null;
        return d.toLocaleDateString('es-MX', { month: 'long', year: 'numeric' });
    } catch {
        return null;
    }
}

export default function GoMartDetailPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [token, setToken] = useState<string | null>(null);
    const [viewerId, setViewerId] = useState<string | null>(null);
    const [listing, setListing] = useState<GomartListing | null>(null);
    const [seller, setSeller] = useState<GomartSellerInfo | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [liked, setLiked] = useState(false);
    const [questions, setQuestions] = useState<GomartQuestionRow[]>([]);
    const [questionsError, setQuestionsError] = useState<string | null>(null);
    const [question, setQuestion] = useState('');

    async function loadAll(accessToken: string | null) {
        setLoadError(null);
        setQuestionsError(null);
        const headers: Record<string, string> = accessToken ? { authorization: `Bearer ${accessToken}` } : {};

        const lCtrl = new AbortController();
        const lTimer = setTimeout(() => lCtrl.abort(), 15_000);
        try {
            const lRes = await fetch(`/api/gomart/listings/${id}`, { headers, cache: 'no-store', signal: lCtrl.signal });
            clearTimeout(lTimer);
            const l = await lRes.json().catch(() => ({}));
            if (lRes.ok) {
                const row = (l as { listing?: GomartListing }).listing || null;
                setListing(row);
                setLiked(Boolean((l as { liked_by_me?: boolean }).liked_by_me));
                const sv = (l as { seller?: GomartSellerInfo }).seller;
                setSeller(
                    sv && typeof sv.id === 'string' && typeof sv.display_name === 'string'
                        ? {
                              id: sv.id,
                              display_name: sv.display_name,
                              avatar_url: typeof sv.avatar_url === 'string' || sv.avatar_url === null ? sv.avatar_url : null,
                              member_since: typeof sv.member_since === 'string' || sv.member_since === null ? sv.member_since : null,
                          }
                        : null,
                );
                if (!row) setLoadError('Anuncio no encontrado.');
            } else {
                setListing(null);
                setSeller(null);
                const err = (l as { error?: string }).error;
                setLoadError(typeof err === 'string' ? err : 'No se pudo cargar el anuncio.');
            }
        } catch (err: unknown) {
            clearTimeout(lTimer);
            const isAbort = err instanceof Error && err.name === 'AbortError';
            setListing(null);
            setLoadError(
                isAbort
                    ? 'La petición tardó demasiado. Comprueba tu conexión e intenta de nuevo.'
                    : `Error de red: ${err instanceof Error ? err.message : 'desconocido'}.`,
            );
        }

        try {
            const qRes = await fetch(`/api/gomart/listings/${id}/questions`, { headers, cache: 'no-store' });
            const q = await qRes.json().catch(() => ({}));
            if (qRes.ok) {
                const qq = (q as { questions?: GomartQuestionRow[] }).questions;
                setQuestions(Array.isArray(qq) ? qq : []);
                setQuestionsError(null);
            } else {
                setQuestions([]);
                const msg = (q as { error?: string }).error;
                setQuestionsError(
                    typeof msg === 'string'
                        ? msg
                        : 'No se pudieron cargar las preguntas. Si acabas de desplegar GoMart, ejecuta la migración SQL en Supabase (tabla gomart_listing_questions).',
                );
            }
        } catch {
            setQuestions([]);
            setQuestionsError('Error de red al cargar preguntas.');
        }
    }

    useEffect(() => {
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setToken(session?.access_token ?? null);
            setViewerId(session?.user?.id ?? null);
        });
        void (async () => {
            const { data } = await supabase.auth.getSession();
            const accessToken = data.session?.access_token ?? null;
            setToken(accessToken);
            setViewerId(data.session?.user?.id ?? null);
            await loadAll(accessToken);
            if (accessToken) {
                await fetch(`/api/gomart/listings/${id}/view`, {
                    method: 'POST',
                    headers: { authorization: `Bearer ${accessToken}` },
                });
            }
        })();
        return () => sub.subscription.unsubscribe();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id]);

    async function heart() {
        if (!token) return;
        const res = await fetch(`/api/gomart/listings/${id}/heart`, {
            method: 'POST',
            headers: { authorization: `Bearer ${token}` },
        });
        if (res.ok) await loadAll(token);
    }

    async function share() {
        await fetch(`/api/gomart/listings/${id}/share`, { method: 'POST' });
        const url = `${window.location.origin}/gomart/${id}`;
        try {
            await navigator.share({ title: listing?.title || 'GoMart', url });
        } catch {
            await navigator.clipboard.writeText(url);
        }
        await loadAll(token);
    }

    async function sendQuestion(e: FormEvent) {
        e.preventDefault();
        if (!question.trim()) return;
        if (!token) {
            alert('Inicia sesión para enviar una pregunta al vendedor.');
            return;
        }
        if (viewerId && listing && listing.seller_id === viewerId) {
            alert('Solo los espectadores pueden enviar preguntas; tú eres el vendedor de este anuncio.');
            return;
        }
        const res = await fetch(`/api/gomart/listings/${id}/questions`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ body: question }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) {
            setQuestion('');
            await loadAll(token);
        } else {
            alert(typeof data.error === 'string' ? data.error : 'No se pudo enviar la pregunta.');
        }
    }

    async function submitAnswer(questionId: string, answer: string) {
        if (!token) return;
        const res = await fetch(`/api/gomart/listings/${id}/questions/${questionId}`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ answer }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok) await loadAll(token);
        else alert(typeof data.error === 'string' ? data.error : 'No se pudo guardar la respuesta.');
    }

    if (loadError) {
        return (
            <div className="mx-auto max-w-lg px-4 py-16 text-center">
                <p className="text-gray-800 font-semibold">{loadError}</p>
                <Link href="/gomart" className="mt-4 inline-block adm-text font-medium underline">
                    Volver a GoMart
                </Link>
            </div>
        );
    }
    if (!listing) return <div className="p-8 text-center text-gray-500">Cargando anuncio...</div>;

    return (
        <GoMartListingGallery
            listing={listing}
            seller={seller}
            token={token}
            viewerId={viewerId}
            liked={liked}
            onHeart={() => void heart()}
            onShare={() => void share()}
            question={question}
            setQuestion={setQuestion}
            questions={questions}
            questionsError={questionsError}
            onSendQuestion={sendQuestion}
            onSubmitAnswer={(qid, ans) => void submitAnswer(qid, ans)}
        />
    );
}

function GoMartListingGallery({
    listing,
    seller,
    token,
    viewerId,
    liked,
    onHeart,
    onShare,
    question,
    setQuestion,
    questions,
    questionsError,
    onSendQuestion,
    onSubmitAnswer,
}: {
    listing: GomartListing;
    seller: GomartSellerInfo | null;
    token: string | null;
    viewerId: string | null;
    liked: boolean;
    onHeart: () => void;
    onShare: () => void;
    question: string;
    setQuestion: (v: string) => void;
    questions: GomartQuestionRow[];
    questionsError: string | null;
    onSendQuestion: (e: FormEvent) => void;
    onSubmitAnswer: (questionId: string, answer: string) => void;
}) {
    const isSeller = Boolean(viewerId && listing.seller_id === viewerId);
    const removed = listing.status === 'deleted';
    const [answerDrafts, setAnswerDrafts] = useState<Record<string, string>>({});

    async function handleDeleteListing() {
        if (!token || !isSeller) return;
        if (!window.confirm('¿Eliminar este anuncio? Dejará de mostrarse en GoMart.')) return;
        const res = await fetch(`/api/gomart/listings/${listing.id}`, {
            method: 'DELETE',
            headers: { authorization: `Bearer ${token}` },
        });
        const j = await res.json().catch(() => ({}));
        if (!res.ok) {
            window.alert(typeof j.error === 'string' ? j.error : 'No se pudo eliminar.');
            return;
        }
        window.location.href = '/gomart/mis-anuncios';
    }

    useEffect(() => {
        const next: Record<string, string> = {};
        for (const q of questions) {
            next[q.id] = q.answer_body ? String(q.answer_body) : '';
        }
        setAnswerDrafts(next);
    }, [questions]);

    const photoUrls = useMemo(
        () =>
            (listing.photos || []).filter((u): u is string => typeof u === 'string' && u.trim().length > 0),
        [listing.photos],
    );
    const [photoIdx, setPhotoIdx] = useState(0);
    const swipeStartXRef = useRef<number | null>(null);

    useEffect(() => {
        setPhotoIdx(0);
    }, [listing.id]);

    useEffect(() => {
        if (photoIdx >= photoUrls.length) setPhotoIdx(0);
    }, [photoIdx, photoUrls.length]);

    const currentUrl = photoUrls[photoIdx] ?? null;

    return (
        <div className="mx-auto max-w-5xl px-4 py-6">
            <div className="grid gap-4 lg:grid-cols-3">
                <div className="lg:col-span-2">
                    {isSeller && removed ? (
                        <div className="mb-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                            Este anuncio está <strong>eliminado</strong> y ya no lo ven otros usuarios. Puedes{' '}
                            <Link href="/gomart/publicar" className="font-bold underline">
                                publicar otro
                            </Link>{' '}
                            o volver a{' '}
                            <Link href="/gomart/mis-anuncios" className="font-bold underline">
                                mis artículos
                            </Link>
                            .
                        </div>
                    ) : null}
                    {isSeller && !removed ? (
                        <div className="mb-4 flex flex-wrap items-center gap-2 rounded-xl border adm-border-light adm-bg-soft p-3">
                            <span className="text-xs font-bold adm-text-ink">Tu publicación</span>
                            <Link
                                href={`/gomart/publicar?edit=${listing.id}`}
                                className="rounded-lg adm-bg-solid px-3 py-1.5 text-xs font-bold"
                            >
                                Editar
                            </Link>
                            <button
                                type="button"
                                onClick={() => void handleDeleteListing()}
                                className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-bold text-red-700 hover:bg-red-50"
                            >
                                Eliminar
                            </button>
                        </div>
                    ) : null}
                    {photoUrls.length === 0 ? (
                        <div className="flex aspect-[4/3] max-h-[420px] w-full items-center justify-center rounded-xl border border-dashed border-gray-200 bg-gray-50 text-sm text-gray-500">
                            Sin fotos en este anuncio
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div
                                className="relative aspect-[4/3] max-h-[min(85vh,520px)] w-full overflow-hidden rounded-xl border border-gray-200 bg-gray-100 touch-manipulation"
                                onTouchStart={(e) => {
                                    swipeStartXRef.current = e.touches[0]?.clientX ?? null;
                                }}
                                onTouchEnd={(e) => {
                                    const start = swipeStartXRef.current;
                                    const end = e.changedTouches[0]?.clientX ?? null;
                                    swipeStartXRef.current = null;
                                    if (start == null || end == null || photoUrls.length <= 1) return;
                                    const delta = end - start;
                                    if (Math.abs(delta) < 40) return;
                                    if (delta < 0) setPhotoIdx((p) => Math.min(photoUrls.length - 1, p + 1));
                                    else setPhotoIdx((p) => Math.max(0, p - 1));
                                }}
                            >
                                {currentUrl ? (
                                    <img
                                        src={currentUrl}
                                        alt={`${listing.title} — foto ${photoIdx + 1}`}
                                        className="h-full w-full object-cover"
                                    />
                                ) : null}
                                {photoUrls.length > 1 && photoIdx > 0 ? (
                                    <button
                                        type="button"
                                        aria-label="Foto anterior"
                                        className="absolute left-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-lg font-bold text-white shadow-md hover:bg-black/60"
                                        onClick={() => setPhotoIdx((p) => Math.max(0, p - 1))}
                                    >
                                        ‹
                                    </button>
                                ) : null}
                                {photoUrls.length > 1 && photoIdx < photoUrls.length - 1 ? (
                                    <button
                                        type="button"
                                        aria-label="Foto siguiente"
                                        className="absolute right-2 top-1/2 z-10 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-lg font-bold text-white shadow-md hover:bg-black/60"
                                        onClick={() => setPhotoIdx((p) => Math.min(photoUrls.length - 1, p + 1))}
                                    >
                                        ›
                                    </button>
                                ) : null}
                                {photoUrls.length > 1 ? (
                                    <div className="absolute top-2 right-2 rounded-full bg-black/55 px-2 py-0.5 text-[11px] font-semibold text-white">
                                        {photoIdx + 1}/{photoUrls.length}
                                    </div>
                                ) : null}
                            </div>
                            {photoUrls.length > 1 ? (
                                <div
                                    className="flex gap-2 overflow-x-auto pb-1 pt-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                                    role="tablist"
                                    aria-label="Miniaturas del anuncio"
                                >
                                    {photoUrls.map((u, i) => (
                                        <button
                                            key={`${u}-${i}`}
                                            type="button"
                                            role="tab"
                                            aria-selected={i === photoIdx}
                                            aria-label={`Ver foto ${i + 1}`}
                                            className={`relative h-16 w-[4.5rem] shrink-0 overflow-hidden rounded-lg border-2 bg-gray-100 transition-all sm:h-[4.5rem] sm:w-20 ${
                                                i === photoIdx
                                                    ? 'border-[var(--admin-p)] ring-2 ring-[var(--admin-p-ring)]'
                                                    : 'border-gray-200 opacity-90 hover:opacity-100'
                                            }`}
                                            onClick={() => setPhotoIdx(i)}
                                        >
                                            <img src={u} alt="" className="h-full w-full object-cover" />
                                        </button>
                                    ))}
                                </div>
                            ) : null}
                        </div>
                    )}
                    <h1 className="mt-4 text-2xl font-black text-gray-900">{listing.title}</h1>
                    <div className="mt-1 text-sm text-gray-500">
                        {listing.seller_city}, {listing.seller_state}
                    </div>
                    <div className="mt-2 text-3xl font-black adm-text">
                        {listing.is_free ? 'Gratis' : `$${Number(listing.price_mxn || 0).toLocaleString('es-MX')}`}
                    </div>
                    <div className="mt-4 space-y-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                        <div>
                            <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">Descripción del artículo</h2>
                            <div className="mt-2 whitespace-pre-wrap text-sm leading-6 text-gray-800">{listing.description}</div>
                        </div>
                        {seller ? (
                            <div className="border-t border-gray-100 pt-4">
                                <h2 className="text-xs font-bold uppercase tracking-wide text-gray-500">Vendedor</h2>
                                <Link
                                    href={`/perfil/${encodeURIComponent(seller.id)}`}
                                    className="mt-2 flex gap-3 rounded-xl p-1 -m-1 transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-p)]"
                                >
                                    {seller.avatar_url ? (
                                        <img
                                            src={seller.avatar_url}
                                            alt=""
                                            className="h-14 w-14 shrink-0 rounded-full object-cover ring-2 ring-gray-100"
                                        />
                                    ) : (
                                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full adm-bg-soft text-xl font-black adm-text-ink ring-2 ring-gray-100">
                                            {(seller.display_name[0] || '?').toUpperCase()}
                                        </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <div className="truncate text-base font-black text-gray-900 underline-offset-2 hover:underline">
                                            {seller.display_name}
                                        </div>
                                        {formatMemberSinceEs(seller.member_since) ? (
                                            <p className="mt-1 text-xs text-gray-600">
                                                En GoPocket desde{' '}
                                                <span className="font-semibold text-gray-800">{formatMemberSinceEs(seller.member_since)}</span>
                                            </p>
                                        ) : (
                                            <p className="mt-1 text-xs text-gray-500">Miembro de GoPocket</p>
                                        )}
                                    </div>
                                </Link>
                            </div>
                        ) : null}
                    </div>

                    {!removed ? (
                        <div className="mt-4 flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={onHeart}
                                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-2 text-sm ${liked ? 'border-[var(--admin-p)] adm-bg-soft adm-text' : 'border-gray-300 bg-white text-gray-700'}`}
                            >
                                <Heart className="h-4 w-4" /> {listing.hearts_count}
                            </button>
                            <button
                                type="button"
                                onClick={onShare}
                                className="inline-flex items-center gap-1 rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700"
                            >
                                <Share2 className="h-4 w-4" /> {listing.shares_count}
                            </button>
                            <span className="inline-flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-600">
                                <Eye className="h-4 w-4" /> {listing.views_count} vistas
                            </span>
                            {!isSeller ? (
                                <Link
                                    href={
                                        token
                                            ? `/mensajes?peer=${encodeURIComponent(listing.seller_id)}`
                                            : `/login?redirectTo=${encodeURIComponent(`/mensajes?peer=${encodeURIComponent(listing.seller_id)}`)}`
                                    }
                                    className="inline-flex items-center gap-1 rounded-xl adm-bg-solid px-3 py-2 text-sm font-semibold"
                                >
                                    <MessageCircle className="h-4 w-4" /> Mandar mensaje
                                </Link>
                            ) : null}
                            <Link
                                href={isSeller ? '/gomart/mis-anuncios' : `/gomart?vendedor=${encodeURIComponent(listing.seller_id)}`}
                                className="inline-flex items-center gap-1 rounded-xl border adm-border bg-white px-3 py-2 text-sm font-semibold adm-text-ink"
                            >
                                {isSeller ? 'Mis artículos en GoMart' : 'Artículos de este vendedor'}
                            </Link>
                        </div>
                    ) : (
                        <div className="mt-4">
                            <Link
                                href="/gomart/mis-anuncios"
                                className="inline-flex items-center gap-1 rounded-xl border adm-border bg-white px-3 py-2 text-sm font-semibold adm-text-ink"
                            >
                                Mis artículos en GoMart
                            </Link>
                        </div>
                    )}

                    <PublishMoreCta className="mt-6" />
                </div>

                <aside id="preguntas" className="rounded-2xl border border-gray-200 bg-white p-4 scroll-mt-24">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-gray-900">Preguntas</h2>
                        <Link href="/gomart/mis-anuncios" className="text-xs font-bold adm-text underline">
                            Mis publicados
                        </Link>
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-gray-600">
                        Cualquier visitante puede ver preguntas y respuestas. <strong>Solo los espectadores</strong> (no el vendedor) pueden
                        publicar una pregunta; <strong>solo el vendedor del anuncio</strong> puede responder. Si te responden y no eres el
                        dueño del anuncio, recibirás un <strong>aviso en la campanita</strong>.
                    </p>
                    {!token ? (
                        <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5">
                            Inicia sesión para preguntar al vendedor.
                        </p>
                    ) : null}
                    {isSeller ? (
                        <p className="mt-2 text-xs font-semibold adm-text-ink adm-bg-soft adm-border-light border rounded-lg px-2 py-1.5">
                            Eres el vendedor: no puedes enviar preguntas en tu propio anuncio; responde debajo de cada pregunta. El comprador
                            verá tu respuesta aquí (con tu nombre y foto) y recibirá notificación la primera vez que contestes.
                        </p>
                    ) : null}
                    <form onSubmit={onSendQuestion} className="mt-2 space-y-2">
                        <textarea
                            value={question}
                            onChange={(e) => setQuestion(e.target.value)}
                            rows={3}
                            placeholder="Escribe una pregunta al vendedor..."
                            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                            disabled={!token || isSeller}
                        />
                        <button
                            type="submit"
                            className="w-full rounded-xl adm-bg-solid px-3 py-2 text-sm font-bold disabled:opacity-50"
                            disabled={!token || isSeller}
                        >
                            Enviar pregunta
                        </button>
                    </form>
                    {questionsError ? (
                        <p className="mt-3 text-xs text-red-700 bg-red-50 border border-red-100 rounded-lg px-2 py-2">{questionsError}</p>
                    ) : null}
                    <div className="mt-3 space-y-3">
                        {questions.map((q) => (
                            <div key={q.id} className="rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm">
                                <div className="flex gap-2">
                                    <Link
                                        href={`/perfil/${encodeURIComponent(q.user_id)}`}
                                        className="shrink-0 rounded-full ring-1 ring-gray-200 transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-p)]"
                                        aria-label={`Ver perfil de ${askerDisplayName(q)}`}
                                    >
                                        {q.profiles?.avatar_url ? (
                                            <img
                                                src={q.profiles.avatar_url}
                                                alt=""
                                                className="h-10 w-10 rounded-full object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-10 w-10 items-center justify-center rounded-full adm-bg-soft text-sm font-black adm-text-ink">
                                                {askerDisplayName(q)[0]?.toUpperCase() ?? '?'}
                                            </div>
                                        )}
                                    </Link>
                                    <div className="min-w-0 flex-1">
                                        <Link
                                            href={`/perfil/${encodeURIComponent(q.user_id)}`}
                                            className="inline-block text-xs font-bold text-gray-900 underline-offset-2 hover:underline"
                                        >
                                            {askerDisplayName(q)}
                                        </Link>
                                        <div className="mt-0.5 text-gray-800">{q.body}</div>
                                        <div className="mt-1 text-[11px] text-gray-500">{new Date(q.created_at).toLocaleString('es-MX')}</div>
                                    </div>
                                </div>
                                {q.answer_body ? (
                                    <div className="mt-3 rounded-lg border adm-border-light bg-white px-3 py-2">
                                        <div className="flex gap-2">
                                            <Link
                                                href={`/perfil/${encodeURIComponent(answerAuthorUserId(q, seller, listing.seller_id))}`}
                                                className="shrink-0 rounded-full ring-1 ring-[var(--admin-p-border-light)] transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--admin-p)]"
                                                aria-label={`Ver perfil de ${answerAuthorDisplayName(q, seller)}`}
                                            >
                                                {answerAuthorAvatar(q, seller) ? (
                                                    <img
                                                        src={answerAuthorAvatar(q, seller)!}
                                                        alt=""
                                                        className="h-10 w-10 rounded-full object-cover"
                                                    />
                                                ) : (
                                                    <div className="flex h-10 w-10 items-center justify-center rounded-full adm-bg-soft text-sm font-black adm-text-ink">
                                                        {answerAuthorDisplayName(q, seller)[0]?.toUpperCase() ?? '?'}
                                                    </div>
                                                )}
                                            </Link>
                                            <div className="min-w-0 flex-1">
                                                <div className="text-[10px] font-black uppercase tracking-wide adm-text">
                                                    Respuesta del vendedor
                                                </div>
                                                <Link
                                                    href={`/perfil/${encodeURIComponent(answerAuthorUserId(q, seller, listing.seller_id))}`}
                                                    className="inline-block text-xs font-bold text-gray-900 underline-offset-2 hover:underline"
                                                >
                                                    {answerAuthorDisplayName(q, seller)}
                                                </Link>
                                                <p className="mt-1 whitespace-pre-wrap text-sm text-gray-800">{q.answer_body}</p>
                                                {q.answer_created_at ? (
                                                    <div className="mt-1 text-[11px] text-gray-500">
                                                        {new Date(q.answer_created_at).toLocaleString('es-MX')}
                                                    </div>
                                                ) : null}
                                            </div>
                                        </div>
                                    </div>
                                ) : null}
                                {isSeller ? (
                                    <div className="mt-3 border-t border-gray-200 pt-3">
                                        <label className="text-[11px] font-bold uppercase text-gray-600">Tu respuesta (pública)</label>
                                        <textarea
                                            value={answerDrafts[q.id] ?? ''}
                                            onChange={(e) => setAnswerDrafts((d) => ({ ...d, [q.id]: e.target.value }))}
                                            rows={2}
                                            placeholder="Responde al comprador..."
                                            className="mt-1 w-full rounded-lg border border-gray-300 px-2 py-1.5 text-sm"
                                        />
                                        <button
                                            type="button"
                                            className="mt-2 w-full rounded-lg bg-gray-900 px-3 py-2 text-xs font-bold text-white hover:bg-gray-800"
                                            onClick={() => onSubmitAnswer(q.id, (answerDrafts[q.id] ?? '').trim())}
                                        >
                                            {q.answer_body ? 'Actualizar respuesta' : 'Publicar respuesta'}
                                        </button>
                                    </div>
                                ) : null}
                            </div>
                        ))}
                        {!questionsError && questions.length === 0 ? (
                            <div className="text-sm text-gray-500">Aún no hay preguntas.</div>
                        ) : null}
                    </div>

                    <PublishMoreCta className="mt-5" />
                </aside>
            </div>
        </div>
    );
}
