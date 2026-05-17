'use client';

import { Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { CoverPanOverlay } from '@/components/social/CoverPanOverlay';
import { useRouter, useSearchParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import {
    Loader2,
    Film,
    Music,
    HardDrive,
    Camera,
    AlertCircle,
    Play,
    Clock,
    Search,
    Link2,
    Settings,
    User,
    X,
    MessageSquare,
    ChevronRight,
    Database,
    Trash2,
    Heart,
    Share2,
    Volume2,
    Sparkles,
    Tv2,
    Zap,
    SplitSquareHorizontal,
    Wallet,
    Users,
    CheckCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { clampCoverFocal } from '@/components/social/ProfileSocialCoverBanner';
import { PlayerWithChat } from '@/components/canal/PlayerWithChat';
import { compressImageInBrowser } from '@/lib/social/compressImageInBrowser';

function formatBytes(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) { v /= 1024; i++; }
    const dec = i >= 4 && v < 100 ? 1 : i >= 3 ? 2 : 1;
    return `${v < 10 && i > 0 ? v.toFixed(dec) : Math.round(v)} ${u[i]}`;
}

function timeAgo(dateStr: string): string {
    const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'Hace un momento';
    if (diff < 3600) return `Hace ${Math.floor(diff / 60)} min`;
    if (diff < 86400) return `Hace ${Math.floor(diff / 3600)} h`;
    if (diff < 604800) return `Hace ${Math.floor(diff / 86400)} días`;
    return new Date(dateStr).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' });
}

interface VideoFileRow {
    id: string;
    title: string | null;
    public_url: string;
    bytes: number;
    content_type: string | null;
    created_at: string;
    description?: string | null;
    thumbnail_url?: string | null;
    like_count?: number | null;
    view_count?: number | null;
    play_count?: number | null;
}

function isAudioMedia(ct: string | null, url: string): boolean {
    const c = (ct || '').toLowerCase();
    if (c.startsWith('audio/')) return true;
    if (/\.(mp3|m4a|aac|wav|flac|opus|ogg)(\?|#|$)/i.test(url) && !/\.ogv(\?|#|$)/i.test(url)) return true;
    return false;
}

interface CurrentUserProfile {
    id: string;
    nickname?: string | null;
    full_name?: string | null;
    avatar_url?: string | null;
}

/** Fila de `creator_channels` (lista / GET). */
interface CreatorChannelRow {
    id: string;
    slug: string;
    display_name: string | null;
    avatar_url: string | null;
    cover_url: string | null;
    cover_focal_x: number | null;
    cover_focal_y: number | null;
    is_default?: boolean;
    subscription_mode?: string | null;
    canal_subscription_benefits?: string | null;
    canal_subscription_price_daily?: number | null;
    canal_subscription_price_weekly?: number | null;
    canal_subscription_price_monthly?: number | null;
    canal_subscription_price_six_months?: number | null;
}

function priceToInput(n: unknown): string {
    if (n == null || n === '') return '';
    const num = typeof n === 'number' ? n : Number(n);
    return Number.isFinite(num) ? String(num) : '';
}

/** `useSearchParams()` a veces va un tick vacío; la URL real sí trae `?channel=`. */
function readChannelQueryParam(sp: { get: (key: string) => string | null }): string {
    const hook = sp.get('channel')?.trim() || '';
    if (hook) return hook;
    if (typeof window !== 'undefined') {
        try {
            return new URLSearchParams(window.location.search).get('channel')?.trim() || '';
        } catch {
            return '';
        }
    }
    return '';
}

function CanalVideosInner() {
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const router = useRouter();
    const searchParams = useSearchParams();
    const [channelsList, setChannelsList] = useState<CreatorChannelRow[]>([]);
    /** Canal que estamos editando; se fija en `loadDashboard` leyendo la URL real (no solo el hook). */
    const [managedChannelId, setManagedChannelId] = useState<string | null>(null);

    // ── Canal cover (independiente del perfil social) ──────────────────
    const [canalCoverUrl, setCanalCoverUrl] = useState<string | null>(null);
    const [canalFocalX, setCanalFocalX] = useState(0.5);
    const [canalFocalY, setCanalFocalY] = useState(0.5);
    const [channelTitle, setChannelTitle] = useState<string>('');
    const [coverUploading, setCoverUploading] = useState(false);
    const [encuadrarOpen, setEncuadrarOpen] = useState(false);
    const [focalSaving, setFocalSaving] = useState(false);
    /** true si `profiles` en Live aún no tiene columnas canal_cover_* (migración pendiente en el servidor). */
    const [canalCoverMigrationPending, setCanalCoverMigrationPending] = useState(false);

    const [files, setFiles] = useState<VideoFileRow[]>([]);
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [playerOpen, setPlayerOpen] = useState(false);
    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [profileUserId, setProfileUserId] = useState<string | null>(null);
    const [currentUserProfile, setCurrentUserProfile] = useState<CurrentUserProfile | null>(null);
    const [videoReactions, setVideoReactions] = useState<{
        smile_count: number;
        dislike_count: number;
        heart_count: number;
        my_reaction: 'smile' | 'dislike' | 'heart' | null;
    }>({ smile_count: 0, dislike_count: 0, heart_count: 0, my_reaction: null });
    const [videoReactionBusy, setVideoReactionBusy] = useState(false);
    
    // ── Identidad del Canal (Independiente) ──────────────────────────
    const [canalName, setCanalName] = useState<string>('');
    const [canalAvatarUrl, setCanalAvatarUrl] = useState<string | null>(null);
    const [isEditingIdentity, setIsEditingIdentity] = useState(false);
    const [savingIdentity, setSavingIdentity] = useState(false);

    // ── Suscripción del Canal ──────────────────────────────────────────
    type SubMode = 'none' | 'profile_only' | 'canal_only' | 'unified' | 'separate';
    const [canalSubMode, setCanalSubMode] = useState<SubMode>('none');
    const [canalSubPriceDaily, setCanalSubPriceDaily] = useState('');
    const [canalSubPriceWeekly, setCanalSubPriceWeekly] = useState('');
    const [canalSubPriceMonthly, setCanalSubPriceMonthly] = useState('');
    const [canalSubPriceSixMonths, setCanalSubPriceSixMonths] = useState('');
    const [canalSubBenefits, setCanalSubBenefits] = useState('');
    const [canalSubSaving, setCanalSubSaving] = useState(false);
    const [canalSubSaved, setCanalSubSaved] = useState(false);
    const [canalSubError, setCanalSubError] = useState('');

    // ── Search & filter ───────────────────────────────────────────────
    const [search, setSearch] = useState('');
    type FilterTab = 'todos' | 'videos' | 'audios' | 'recientes' | 'pesados';
    const [activeFilter, setActiveFilter] = useState<FilterTab>('todos');

    const selected = useMemo(
        () => files.find((f) => f.id === selectedId) ?? null,
        [files, selectedId],
    );
    const selectedIsAudio = selected ? isAudioMedia(selected.content_type, selected.public_url) : false;

    const applyChannelRow = useCallback((row: CreatorChannelRow) => {
        const cu = row.cover_url?.trim() || '';
        const cAvatar = row.avatar_url?.trim() || '';
        const cName = row.display_name?.trim() || '';
        setCanalCoverUrl(cu || null);
        setCanalAvatarUrl(cAvatar || null);
        setCanalName(cName);
        if (cName) setChannelTitle(cName);
        setCanalFocalX(clampCoverFocal(row.cover_focal_x));
        setCanalFocalY(clampCoverFocal(row.cover_focal_y));
        setCanalCoverMigrationPending(false);
        const subMode = typeof row.subscription_mode === 'string' ? row.subscription_mode : 'none';
        setCanalSubMode(subMode as SubMode);
        setCanalSubPriceDaily(priceToInput(row.canal_subscription_price_daily));
        setCanalSubPriceWeekly(priceToInput(row.canal_subscription_price_weekly));
        setCanalSubPriceMonthly(priceToInput(row.canal_subscription_price_monthly));
        setCanalSubPriceSixMonths(priceToInput(row.canal_subscription_price_six_months));
        setCanalSubBenefits(typeof row.canal_subscription_benefits === 'string' ? row.canal_subscription_benefits : '');
    }, []);

    const refreshChannelList = useCallback(
        async (accessToken: string, channelId: string) => {
            const h = { Authorization: `Bearer ${accessToken}` };
            const chRes = await fetch('/api/creator-channels', { headers: h });
            const chJson = await chRes.json().catch(() => ({}));
            const list: CreatorChannelRow[] = Array.isArray(chJson.channels) ? chJson.channels : [];
            setChannelsList(list);
            const row = list.find((c) => c.id === channelId);
            if (row) applyChannelRow(row);
        },
        [applyChannelRow],
    );

    const loadDashboard = useCallback(async (accessToken: string) => {
        setErr(null);
        const h = { Authorization: `Bearer ${accessToken}` };
        const chRes = await fetch('/api/creator-channels', { headers: h });
        const chJson = await chRes.json().catch(() => ({}));
        const list: CreatorChannelRow[] = Array.isArray(chJson.channels) ? chJson.channels : [];
        setChannelsList(list);

        if (list.length === 0) {
            setFiles([]);
            setManagedChannelId(null);
            setLoading(false);
            return;
        }

        const param = readChannelQueryParam(searchParams);
        const fromUrl = param && list.some((c) => c.id === param) ? param : '';
        const effectiveId = fromUrl || list.find((c) => c.is_default)?.id || list[0].id;
        setManagedChannelId(effectiveId);
        const row = list.find((c) => c.id === effectiveId);
        if (row) applyChannelRow(row);

        const [profRes, vidRes] = await Promise.all([
            fetch('/api/profile', { headers: h }),
            fetch(`/api/storage/video?channelId=${encodeURIComponent(effectiveId)}`, { headers: h }),
        ]);

        const profJson = await profRes.json().catch(() => ({}));
        if (profRes.ok && profJson.profile) {
            const p = profJson.profile as Record<string, unknown>;
            setCurrentUserProfile({
                id: String(p.id),
                nickname: p.nickname as string,
                full_name: p.full_name as string,
                avatar_url: p.avatar_url as string,
            });
            const nick = typeof p.nickname === 'string' ? p.nickname : '';
            const fn = typeof p.full_name === 'string' ? p.full_name : '';
            if (row && !row.display_name?.trim()) {
                setChannelTitle(nick ? `@${nick}` : fn || 'Tu canal');
            }
        }

        const vidJson = await vidRes.json().catch(() => ({}));
        if (!vidRes.ok) {
            setErr(vidJson.error || 'No se pudo cargar el almacén de vídeos');
            setFiles([]);
        } else {
            setFiles(Array.isArray(vidJson.files) ? vidJson.files : []);
        }
        setLoading(false);
    }, [applyChannelRow, searchParams]);

    /** Si falta `?channel=` o es inválido, fija la URL al canal por defecto (marcador para “este” canal). */
    useEffect(() => {
        if (!channelsList.length) return;
        const pid = readChannelQueryParam(searchParams);
        if (pid && channelsList.some((c) => c.id === pid)) return;
        const defId = channelsList.find((c) => c.is_default)?.id ?? channelsList[0].id;
        router.replace(`/dashboard/canal-videos?channel=${encodeURIComponent(defId)}`);
    }, [channelsList, searchParams, router]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setToken(data.session?.access_token ?? null);
            setProfileUserId(data.session?.user?.id ?? null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setToken(session?.access_token ?? null);
            setProfileUserId(session?.user?.id ?? null);
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) {
            setFiles([]);
            setChannelsList([]);
            setManagedChannelId(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        void loadDashboard(token);
    }, [token, loadDashboard]);

    useEffect(() => {
        if (!playerOpen || !selected?.id || !token) return;
        let cancelled = false;
        void (async () => {
            const r = await fetch(`/api/storage/video/${selected.id}/reaction`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            const j = await r.json().catch(() => ({}));
            if (cancelled || !r.ok) return;
            setVideoReactions({
                smile_count: typeof j.smile_count === 'number' ? j.smile_count : Number(selected.like_count) || 0,
                dislike_count: typeof j.dislike_count === 'number' ? j.dislike_count : 0,
                heart_count: typeof j.heart_count === 'number' ? j.heart_count : 0,
                my_reaction:
                    j.my_reaction === 'smile' || j.my_reaction === 'dislike' || j.my_reaction === 'heart'
                        ? j.my_reaction
                        : null,
            });
        })();
        return () => {
            cancelled = true;
        };
    }, [selected?.id, selected?.like_count, token, playerOpen]);

    // Auto-selecciona el primer video al cargar la lista
    useEffect(() => {
        if (selectedId) return; // si ya hay uno seleccionado, no cambiar
        const firstVideo = files.find((f) => !isAudioMedia(f.content_type, f.public_url));
        if (firstVideo) setSelectedId(firstVideo.id);
    }, [files]); // eslint-disable-line react-hooks/exhaustive-deps

    // Portada: solo la fila `creator_channels` del canal activo (no mezcla con perfil ni otros canales).
    const handleCoverUpload = async (file: File) => {
        if (!token || !managedChannelId) return;
        setCoverUploading(true);
        setErr(null);
        try {
            const compressed = await compressImageInBrowser(file, 3.5, 3000);
            const form = new FormData();
            form.append('files', compressed);
            form.append('purpose', 'channel_cover');
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json();
            if (!res.ok || !data.urls?.[0]) { setErr(data.error || 'No se pudo subir la imagen'); return; }
            const newUrl = data.urls[0] as string;
            const saveRes = await fetch(`/api/creator-channels/${encodeURIComponent(managedChannelId)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ cover_url: newUrl }),
            });
            const saveData = await saveRes.json().catch(() => ({}));
            if (!saveRes.ok) { setErr(saveData.error || 'No se pudo guardar la portada del canal'); return; }
            setCanalCoverUrl(newUrl);
            await refreshChannelList(token, managedChannelId);
        } catch (e: unknown) {
            setErr(e instanceof Error ? e.message : 'Error al subir portada');
        } finally {
            setCoverUploading(false);
        }
    };

    const saveFocal = async (x: number, y: number) => {
        if (!token || !managedChannelId) return;
        setFocalSaving(true);
        try {
            await fetch(`/api/creator-channels/${encodeURIComponent(managedChannelId)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({ cover_focal_x: x, cover_focal_y: y }),
            });
            setCanalFocalX(x);
            setCanalFocalY(y);
            await refreshChannelList(token, managedChannelId);
        } finally {
            setFocalSaving(false);
        }
    };

    const handleCanalAvatarUpload = async (file: File) => {
        if (!token) return;
        setErr(null);
        try {
            const compressed = await compressImageInBrowser(file, 3.5, 2000);
            const form = new FormData();
            form.append('files', compressed);
            form.append('purpose', 'profile'); // Perfil de canal
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: form,
            });
            const data = await res.json();
            if (!res.ok || !data.urls?.[0]) throw new Error(data.error || 'Error al subir avatar');
            const newUrl = data.urls[0];
            setCanalAvatarUrl(newUrl);
            toast.success('Nueva imagen de canal cargada localmente. ¡No olvides Guardar!');
        } catch (e: any) {
            setErr(e.message);
        }
    };

    const handleIdentitySave = async () => {
        if (!token || savingIdentity || !managedChannelId) return;
        setSavingIdentity(true);
        try {
            const res = await fetch(`/api/creator-channels/${encodeURIComponent(managedChannelId)}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    display_name: canalName.trim() || null,
                    avatar_url: canalAvatarUrl,
                }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al guardar');
            setChannelTitle(canalName || (currentUserProfile?.nickname ? `@${currentUserProfile.nickname}` : (currentUserProfile?.full_name || 'Tu canal')));
            setIsEditingIdentity(false);
            toast.success('Identidad del canal actualizada');
            await refreshChannelList(token, managedChannelId);
        } catch (e: any) {
            toast.error(e.message);
        } finally {
            setSavingIdentity(false);
        }
    };

    // Selecciona un video para el reproductor inline (ya no abre modal)
    const openPlayer = (id: string) => {
        setSelectedId(id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    /** Misma API que el Almacén: borra en BD, cuota y objeto en R2. */
    async function removeFile(id: string) {
        if (!token) return;
        if (
            !confirm(
                '¿Eliminar este archivo? Se borrará del almacenamiento R2 y se liberará espacio de tu cuota. No se puede deshacer.',
            )
        ) {
            return;
        }
        const h = { Authorization: `Bearer ${token}` };
        setDeletingId(id);
        setErr(null);
        try {
            const res = await fetch(`/api/storage/video/${id}`, { method: 'DELETE', headers: h });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(data.error || 'No se pudo eliminar');
                return;
            }
            if (selectedId === id) {
                setSelectedId(null);
            }
            await loadDashboard(token);
        } finally {
            setDeletingId(null);
        }
    }

    async function setVideoReaction(reaction: 'smile' | 'dislike' | 'heart') {
        if (!token || !selected) return;
        setVideoReactionBusy(true);
        try {
            const r = await fetch(`/api/storage/video/${selected.id}/reaction`, {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ reaction }),
            });
            const j = await r.json().catch(() => ({}));
            if (r.ok) {
                const smile = typeof j.smile_count === 'number' ? j.smile_count : 0;
                setVideoReactions({
                    smile_count: smile,
                    dislike_count: typeof j.dislike_count === 'number' ? j.dislike_count : 0,
                    heart_count: typeof j.heart_count === 'number' ? j.heart_count : 0,
                    my_reaction:
                        j.my_reaction === 'smile' || j.my_reaction === 'dislike' || j.my_reaction === 'heart'
                            ? j.my_reaction
                            : null,
                });
                setFiles((prev) =>
                    prev.map((x) => (x.id === selected.id ? { ...x, like_count: smile } : x)),
                );
            }
        } finally {
            setVideoReactionBusy(false);
        }
    }

    function shareSelected() {
        if (!selected) return;
        const watchUrl =
            typeof window !== 'undefined'
                ? `${window.location.origin}/v/${encodeURIComponent(selected.id)}`
                : '';
        const text = String(selected.description || selected.title || 'Contenido en GoPocket').trim();
        if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            void navigator
                .share({ title: selected.title || 'GoPocket Live', text, url: watchUrl })
                .catch(() => void navigator.clipboard.writeText(watchUrl));
        } else {
            void navigator.clipboard.writeText(watchUrl);
            window.alert('Enlace copiado al portapapeles');
        }
    }

    const totalBytes = files.reduce((acc, f) => acc + f.bytes, 0);
    const videos = files.filter((f) => !isAudioMedia(f.content_type, f.public_url));
    const audios = files.filter((f) => isAudioMedia(f.content_type, f.public_url));

    // ── Derived: filtered + searched list ─────────────────────────────
    const filteredFiles = (() => {
        let list = [...files];
        if (activeFilter === 'videos') list = list.filter((f) => !isAudioMedia(f.content_type, f.public_url));
        else if (activeFilter === 'audios') list = list.filter((f) => isAudioMedia(f.content_type, f.public_url));
        else if (activeFilter === 'recientes') list = list.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 20);
        else if (activeFilter === 'pesados') list = list.sort((a, b) => b.bytes - a.bytes);
        if (search.trim()) {
            const q = search.trim().toLowerCase();
            list = list.filter((f) => (f.title || '').toLowerCase().includes(q) || (f.description || '').toLowerCase().includes(q));
        }
        return list;
    })();
    const filteredVideos = filteredFiles.filter((f) => !isAudioMedia(f.content_type, f.public_url));
    const filteredAudios = filteredFiles.filter((f) => isAudioMedia(f.content_type, f.public_url));

    if (!token && !loading) {
        return (
            <div className="p-8 max-w-lg mx-auto text-center">
                <Film className="w-16 h-16 mx-auto text-gray-400 mb-4" />
                <p className="text-gray-600 text-sm">Inicia sesión para ver tu canal.</p>
            </div>
        );
    }

    if (token && !loading && channelsList.length === 0) {
        return (
            <div className="mx-auto max-w-lg px-4 py-16 text-center">
                <Tv2 className="mx-auto h-14 w-14 adm-icon mb-4" />
                <h1 className="text-xl font-black text-gray-900">Aún no tienes canales</h1>
                <p className="mt-2 text-sm text-gray-600">
                    Crea tu primer canal (o espera a que la base de datos termine de configurarse). Ahí podrás editar portada, logo y biblioteca por separado.
                </p>
                <Link
                    href="/dashboard/mis-canales"
                    className="mt-6 inline-flex items-center gap-2 rounded-xl gom-accent-bg px-5 py-2.5 text-sm font-bold "
                >
                    Ir a Mis canales
                    <ChevronRight className="h-4 w-4" />
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-full">
            {channelsList.length > 1 && managedChannelId && (
                <div className="border-b border-gray-200 bg-white px-4 py-2.5 md:px-8 flex flex-wrap items-center gap-3 justify-between">
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] font-black uppercase tracking-widest text-gray-500">Canal</span>
                        <select
                            value={managedChannelId}
                            onChange={(e) => {
                                const id = e.target.value;
                                router.push(`/dashboard/canal-videos?channel=${encodeURIComponent(id)}`);
                            }}
                            className="rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-bold text-gray-900 focus:border-[var(--admin-p)] focus:outline-none focus:ring-1 focus:ring-[color:var(--admin-p-border)] max-w-[min(100vw-2rem,280px)]"
                        >
                            {channelsList.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.display_name?.trim() || c.slug}
                                    {c.is_default ? ' · principal' : ''}
                                </option>
                            ))}
                        </select>
                    </div>
                    <Link
                        href="/dashboard/mis-canales"
                        className="text-[11px] font-bold text-violet-600 hover:underline"
                    >
                        Crear u otro canal
                    </Link>
                </div>
            )}
            {/* ── Hero / Banner ─────────────────────────────────────────── */}
            <div className="relative w-full overflow-hidden bg-gradient-to-br from-[#1a0a2e] via-[#12141a] to-black group">
                {/* Aspect Ratio Spacer (3:1 aprox, compatible con perfiles sociales) */}
                <div style={{ paddingTop: '33.3333%' }} />

                <div className="absolute inset-0 w-full h-full">
                    {canalCoverUrl ? (
                        <img
                            src={canalCoverUrl}
                            alt=""
                            draggable={false}
                            className="object-cover motion-reduce:transition-none pointer-events-none select-none"
                            style={{
                                display: 'block',
                                width: '100%',
                                height: '100%',
                                objectPosition: `${(canalFocalX * 100).toFixed(2)}% ${(canalFocalY * 100).toFixed(2)}%`,
                                objectFit: 'cover',
                                willChange: 'object-position',
                                userSelect: 'none',
                                WebkitUserDrag: 'none',
                            }}
                        />
                    ) : (
                        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,color-mix(in_srgb,var(--admin-p)_24%,transparent),transparent_60%),radial-gradient(ellipse_at_bottom_right,#7c3aed30,transparent_60%)]" />
                    )}

                    {/* Drag-to-pan overlay */}
                    {encuadrarOpen && canalCoverUrl && (
                        <div className="absolute inset-0 z-10">
                            <CoverPanOverlay
                                enabled
                                focalX={canalFocalX}
                                focalY={canalFocalY}
                                onLive={(x, y) => {
                                    setCanalFocalX(x);
                                    setCanalFocalY(y);
                                }}
                                onCommit={(x, y) => {
                                    void saveFocal(x, y);
                                }}
                            />
                        </div>
                    )}

                    {/* Gradient overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-[#0d0e12] via-black/40 to-black/10 pointer-events-none" />
                </div>


                {/* Bottom content — con encuadrar abierto: sin esto, la franja a ancho completo queda encima del CoverPanOverlay y roba el arrastre. */}
                <div
                    className={`absolute bottom-0 left-0 right-0 px-5 md:px-10 pb-5 flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3 ${
                        encuadrarOpen
                            ? 'pointer-events-none [&_a]:pointer-events-auto [&_button]:pointer-events-auto [&_label]:pointer-events-auto'
                            : ''
                    }`}
                >
                    <div className="flex items-center gap-4">
                        <div className="w-16 h-16 md:w-20 md:h-20 rounded-full bg-white/10 shrink-0 overflow-hidden border-2 border-white/20 shadow-2xl backdrop-blur-md flex items-center justify-center">
                            {canalAvatarUrl ? (
                                <img src={canalAvatarUrl} alt="" className="w-full h-full object-cover" />
                            ) : currentUserProfile?.avatar_url ? (
                                <img src={currentUserProfile.avatar_url} alt="" className="w-full h-full object-cover" />
                            ) : (
                                <User className="w-8 h-8 text-white/20" />
                            )}
                        </div>
                        <div>
                            <h1 className="text-2xl md:text-3xl font-black text-white tracking-tight drop-shadow-lg">
                                {channelTitle || 'Tu canal'}
                            </h1>
                            <div className="flex items-center gap-3 mt-1.5 flex-wrap">
                                <span className="text-[11px] text-white/50 font-medium flex items-center gap-1">
                                    <Film className="w-3.5 h-3.5" /> {videos.length} videos
                                </span>
                                {audios.length > 0 && (
                                    <span className="text-[11px] text-white/50 font-medium flex items-center gap-1">
                                        <Volume2 className="w-3.5 h-3.5" /> {audios.length} audios
                                    </span>
                                )}
                                {files.length > 0 && (
                                    <span className="text-[11px] text-white/50 font-medium flex items-center gap-1">
                                        <Database className="w-3.5 h-3.5" /> {formatBytes(totalBytes)} almacenados
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <button
                            type="button"
                            onClick={() => setIsEditingIdentity(true)}
                            className="inline-flex items-center gap-2 rounded-xl bg-white text-black hover:bg-gray-100 px-3.5 py-2 text-xs font-black transition-all duration-300 shadow-xl"
                        >
                            <Settings className="w-3.5 h-3.5" />
                            Editar Canal
                        </button>
                        {/* Encuadrar — solo visible si hay portada */}
                        {canalCoverUrl && (
                            <button
                                type="button"
                                onClick={() => setEncuadrarOpen((o) => !o)}
                                className="inline-flex items-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition-colors"
                            >
                                Encuadrar
                            </button>
                        )}
                        <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition-colors">
                            {coverUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Camera className="w-3.5 h-3.5" />}
                            {canalCoverUrl ? 'Cambiar portada' : 'Subir portada'}
                            <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp,image/gif"
                                className="hidden"
                                disabled={coverUploading || !token}
                                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void handleCoverUpload(f); }}
                            />
                        </label>
                        <Link
                            href={managedChannelId ? `/dashboard/almacen-videos?channel=${encodeURIComponent(managedChannelId)}` : '/dashboard/almacen-videos'}
                            className="inline-flex items-center gap-2 rounded-xl gom-accent-bg border border-transparent px-3.5 py-2 text-xs font-bold transition-colors shadow-lg"
                        >
                            <HardDrive className="w-3.5 h-3.5" />
                            Subir videos
                            <ChevronRight className="w-3 h-3" />
                        </Link>
                        {managedChannelId ? (
                            <button
                                type="button"
                                onClick={() => {
                                    const u = `${window.location.origin}/canal/${encodeURIComponent(managedChannelId)}`;
                                    void navigator.clipboard.writeText(u).then(() => {
                                        toast.success('Enlace público del canal copiado');
                                    });
                                }}
                                className="inline-flex items-center gap-2 rounded-xl bg-black/50 hover:bg-black/70 border border-white/20 px-3.5 py-2 text-xs font-bold text-white backdrop-blur-sm transition-colors"
                                title="Comparte este enlace para que otros vean tu canal"
                            >
                                <Link2 className="w-3.5 h-3.5" />
                                Enlace público
                            </button>
                        ) : null}
                    </div>
                </div>
            </div>

            {/* ── Encuadrar panel ───────────────────────────────────────── */}
            {encuadrarOpen && canalCoverUrl && (
                <div className="bg-[#0d0e12] border-b border-white/10 px-5 md:px-10 py-4 animate-in slide-in-from-top-2 duration-200">
                    <p className="text-[10px] font-black uppercase tracking-widest text-white/40 mb-3">
                        Ajustar encuadre de la portada del canal
                    </p>
                    <div className="grid sm:grid-cols-2 gap-4 max-w-lg">
                        <div>
                            <label className="text-[10px] text-white/50 font-bold mb-1 block">Horizontal</label>
                            <input
                                type="range" min={0} max={1} step={0.01}
                                value={canalFocalX}
                                onInput={(e) => setCanalFocalX(Number((e.target as HTMLInputElement).value))}
                                onChange={(e) => setCanalFocalX(Number(e.target.value))}
                                className="w-full min-h-[44px] accent-[var(--admin-p)] touch-manipulation [-webkit-tap-highlight-color:transparent]"
                            />
                            <div className="flex justify-between text-[9px] text-white/25 mt-0.5">
                                <span>◀ Izquierda</span><span>Derecha ▶</span>
                            </div>
                        </div>
                        <div>
                            <label className="text-[10px] text-white/50 font-bold mb-1 block">Vertical</label>
                            <input
                                type="range" min={0} max={1} step={0.01}
                                value={canalFocalY}
                                onInput={(e) => setCanalFocalY(Number((e.target as HTMLInputElement).value))}
                                onChange={(e) => setCanalFocalY(Number(e.target.value))}
                                className="w-full min-h-[44px] accent-[var(--admin-p)] touch-manipulation [-webkit-tap-highlight-color:transparent]"
                            />
                            <div className="flex justify-between text-[9px] text-white/25 mt-0.5">
                                <span>▲ Arriba</span><span>Abajo ▼</span>
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-3 mt-4">
                        <button
                            type="button"
                            disabled={focalSaving}
                            onClick={() => { void saveFocal(canalFocalX, canalFocalY); setEncuadrarOpen(false); }}
                            className="inline-flex items-center gap-2 rounded-xl gom-accent-bg px-4 py-2 text-xs font-bold transition-colors disabled:opacity-50"
                        >
                            {focalSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
                            Guardar encuadre
                        </button>
                        <button
                            type="button"
                            onClick={() => setEncuadrarOpen(false)}
                            className="text-xs text-white/40 hover:text-white/70 transition-colors"
                        >
                            Cancelar
                        </button>
                    </div>
                </div>
            )}

            {/* ── Body ──────────────────────────────────────────────────── */}
            <div className="max-w-6xl mx-auto px-4 md:px-8 py-8 space-y-10">
                {err && (
                    <div className="flex items-start gap-2 rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-amber-100 text-sm">
                        <AlertCircle className="w-5 h-5 shrink-0 text-amber-400 mt-0.5" />
                        <span>{err}</span>
                    </div>
                )}

                {canalCoverMigrationPending && !err && (
                    <div className="flex items-start gap-2 rounded-2xl border border-sky-500/25 bg-sky-500/10 px-4 py-3 text-sky-100/95 text-sm">
                        <AlertCircle className="w-5 h-5 shrink-0 text-sky-400 mt-0.5" />
                        <span>
                            La portada del canal aún no se puede guardar en la base hasta aplicar la migración en el proyecto
                            GoPocket Live (archivo{' '}
                            <code className="text-xs bg-black/20 px-1 rounded">supabase/migrations/20260417010000_canal_cover.sql</code>
                            ). Quien despliega el backend puede ejecutar en la carpeta del repo:{' '}
                            <code className="text-xs bg-black/20 px-1 rounded">npm run migrate:canal-cover</code>
                        </span>
                    </div>
                )}

                {loading ? (
                    <div className="flex items-center justify-center gap-2 py-32 text-gray-500">
                        <Loader2 className="w-6 h-6 animate-spin" />
                        <span className="text-sm">Cargando biblioteca…</span>
                    </div>
                ) : files.length === 0 ? (
                    /* ── Empty state ── */
                    <div className="flex flex-col items-center justify-center py-24 gap-5 text-center">
                        <div className="w-20 h-20 rounded-3xl bg-gray-100 border border-gray-200 flex items-center justify-center">
                            <Film className="w-9 h-9 text-gray-400" />
                        </div>
                        <div>
                            <p className="text-gray-900 font-bold text-lg">Tu biblioteca está vacía</p>
                            <p className="text-gray-600 text-sm mt-1 max-w-xs">
                                Sube videos pesados (más de 300 MB) al Almacén para que aparezcan aquí.
                            </p>
                        </div>
                        <Link
                            href={managedChannelId ? `/dashboard/almacen-videos?channel=${encodeURIComponent(managedChannelId)}` : '/dashboard/almacen-videos'}
                            className="inline-flex items-center gap-2 rounded-xl gom-accent-bg px-5 py-2.5 text-sm font-bold transition-colors"
                        >
                            <HardDrive className="w-4 h-4" />
                            Ir al Almacén de videos
                        </Link>
                    </div>
                ) : (
                    <>
                        {/* ── Search + Filter bar ── */}
                        <div className="space-y-3">
                            {/* Buscador */}
                            <div className="relative">
                                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 pointer-events-none" />
                                <input
                                    type="search"
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    placeholder="Buscar en tu biblioteca…"
                                    className="w-full bg-white border border-gray-200 rounded-2xl pl-11 pr-10 py-3 text-sm text-gray-900 placeholder-gray-400 shadow-sm focus:outline-none focus:border-[var(--admin-p)] focus:ring-2 focus:ring-[var(--admin-p)]/20 transition-colors"
                                />
                                {search && (
                                    <button
                                        type="button"
                                        onClick={() => setSearch('')}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full bg-gray-200 hover:bg-gray-300 flex items-center justify-center text-gray-500 text-sm font-bold transition-colors"
                                    >
                                        ×
                                    </button>
                                )}
                            </div>
                            {/* Filtros */}
                            <div className="flex items-center gap-2.5 flex-wrap">
                                {([
                                    { id: 'todos',     label: 'Todos' },
                                    { id: 'videos',    label: 'Videos' },
                                    { id: 'audios',    label: 'Audios' },
                                    { id: 'recientes', label: 'Recientes' },
                                    { id: 'pesados',   label: 'Pesados' },
                                ] as const).map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setActiveFilter(tab.id)}
                                        className={`px-5 py-2 rounded-2xl text-[11px] font-black uppercase tracking-wider border transition-all duration-300 ${
                                            activeFilter === tab.id
                                                ? 'gom-accent-bg border-[color:var(--admin-p)] text-white shadow-[0_8px_15px_-3px_color-mix(in_srgb,var(--admin-p)_35%,transparent)] scale-105'
                                                : 'bg-white border-gray-300 text-gray-800 shadow-sm hover:bg-gray-50 hover:border-gray-400'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* ── Player + Chat ── */}
                        {selected && !selectedIsAudio && (
                            <PlayerWithChat
                                selected={selected}
                                videoReactions={videoReactions}
                                videoReactionBusy={videoReactionBusy}
                                setVideoReaction={(r) => void setVideoReaction(r)}
                                token={token}
                                shareSelected={shareSelected}
                                onOpenGiftPanel={() => {}}
                                showRegalar={false}
                                currentUserProfile={currentUserProfile}
                                channelBranding={{
                                    name: canalName || channelTitle,
                                    avatar_url: canalAvatarUrl,
                                    owner_id: profileUserId || '',
                                }}
                                onVideoStatsUpdate={(fileId, c) => {
                                    setFiles((prev) =>
                                        prev.map((f) =>
                                            f.id === fileId
                                                ? { ...f, view_count: c.view_count, play_count: c.play_count }
                                                : f,
                                        ),
                                    );
                                }}
                            />
                        )}

                        {/* ── Sin resultados ── */}
                        {filteredFiles.length === 0 && (
                            <div className="text-center py-16 text-gray-600">
                                <Film className="w-10 h-10 mx-auto mb-3 text-gray-400" />
                                <p className="text-sm">No se encontraron resultados para «{search}»</p>
                                <button type="button" onClick={() => { setSearch(''); setActiveFilter('todos'); }} className="mt-3 text-xs text-[var(--admin-p)] hover:underline">Limpiar filtros</button>
                            </div>
                        )}

                        {/* ── Video grid ── */}
                        {filteredVideos.length > 0 && (
                            <section className="mt-8">
                                <h2 className="text-[11px] font-black uppercase tracking-[0.18em] text-gray-700 mb-5 flex items-center gap-3">
                                    <span className="w-8 h-px bg-gray-300" />
                                    Videos ({filteredVideos.length})
                                    <span className="flex-1 h-px bg-gray-200" />
                                </h2>
                                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
                                    {filteredVideos.map((f) => (
                                        <div
                                            key={f.id}
                                            className={`group relative rounded-2xl overflow-hidden border transition-all duration-500 hover:-translate-y-1.5 ${
                                                selectedId === f.id
                                                    ? 'border-[color:var(--admin-p)] shadow-[0_0_40px_-10px_color-mix(in_srgb,var(--admin-p)_30%,transparent)] bg-[#1a0a14]'
                                                    : 'bg-[#0d0e12]/60 border-white/5 hover:border-white/20 hover:bg-[#12141a]'
                                            }`}
                                        >
                                            <button
                                                type="button"
                                                onClick={() => openPlayer(f.id)}
                                                className="w-full text-left"
                                            >
                                                <div className="relative w-full aspect-video bg-black/40 overflow-hidden">
                                                    {f.thumbnail_url ? (
                                                        <img src={f.thumbnail_url} alt="" className="w-full h-full object-contain transition-transform duration-700 group-hover:scale-110" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center bg-white/[0.02]">
                                                            <Film className="w-8 h-8 text-white/5" />
                                                        </div>
                                                    )}
                                                    
                                                    {/* Play Overlay */}
                                                    <div className="absolute inset-0 bg-[var(--admin-p)]/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center backdrop-blur-[1px]">
                                                        <div className="w-10 h-10 rounded-full gom-accent-bg flex items-center justify-center shadow-2xl scale-75 group-hover:scale-100 transition-transform">
                                                            <Play className="w-5 h-5 fill-current ml-0.5" />
                                                        </div>
                                                    </div>

                                                    <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded-md bg-black/70 text-[10px] font-black text-white/80 backdrop-blur-md border border-white/10 group-hover:border-[var(--admin-p)]/30 transition-colors">
                                                        {formatBytes(f.bytes)}
                                                    </div>
                                                </div>
                                                <div className="p-4">
                                                    <h4 className={`text-[13px] font-bold leading-tight line-clamp-2 mb-2 transition-colors duration-300 ${
                                                        selectedId === f.id ? 'text-[var(--admin-p)]' : 'text-white/80 group-hover:text-white'
                                                    }`}>
                                                        {f.title || 'Sin título'}
                                                    </h4>
                                                    <div className="flex items-center gap-3 text-[10px] font-bold text-white/20 group-hover:text-white/40 transition-colors">
                                                        <span>{timeAgo(f.created_at)}</span>
                                                        {typeof f.like_count === 'number' && f.like_count > 0 && (
                                                            <div className="flex items-center gap-1 text-[color:color-mix(in_srgb,var(--admin-p)_55%,transparent)]">
                                                                <Heart className="w-3 h-3 fill-current" /> {f.like_count}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </button>
                                            
                                            {/* Action Overlay Button (Delete) */}
                                            <button
                                                type="button"
                                                disabled={deletingId === f.id}
                                                className="absolute top-2 right-2 w-8 h-8 rounded-xl bg-black/60 backdrop-blur-md border border-white/5 text-white/30 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-all hover:bg-red-500 hover:text-white hover:border-red-400 z-10"
                                                onClick={(e) => { e.stopPropagation(); void removeFile(f.id); }}
                                            >
                                                {deletingId === f.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}

                        {/* ── Audio list ── */}
                        {filteredAudios.length > 0 && (
                            <section>
                                <h2 className="text-xs font-black uppercase tracking-[0.18em] text-gray-700 mb-4">
                                    Audios · {filteredAudios.length}
                                </h2>
                                <div className="space-y-2">
                                    {filteredAudios.map((f) => (
                                        <div
                                            key={f.id}
                                            className="group flex items-center gap-2 rounded-2xl bg-[#12141a] border border-white/8 hover:border-white/20 pr-2 transition-all duration-200"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => openPlayer(f.id)}
                                                className="flex-1 min-w-0 text-left flex items-center gap-4 px-4 py-3.5"
                                            >
                                                <div className="w-11 h-11 shrink-0 rounded-xl bg-emerald-500/15 flex items-center justify-center group-hover:bg-emerald-500/25 transition-colors">
                                                    <Music className="w-5 h-5 text-emerald-400" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-semibold text-white truncate">{f.title || 'Sin título'}</p>
                                                    <p className="text-[10px] text-white/35 mt-0.5 flex items-center gap-2">
                                                        <Clock className="w-3 h-3" /> {timeAgo(f.created_at)} · {formatBytes(f.bytes)}
                                                    </p>
                                                </div>
                                                <Play className="w-4 h-4 text-white/30 group-hover:text-white/70 transition-colors shrink-0" />
                                            </button>
                                            <button
                                                type="button"
                                                title="Eliminar de R2"
                                                disabled={deletingId === f.id}
                                                className="p-2.5 rounded-xl text-white/50 hover:text-red-400 hover:bg-red-500/15 transition-colors disabled:opacity-50 shrink-0"
                                                onClick={() => void removeFile(f.id)}
                                            >
                                                {deletingId === f.id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-4 h-4" />
                                                )}
                                            </button>
                                        </div>
                                    ))}
                                </div>
                            </section>
                        )}
                    </>
                )}

                <p className="text-[11px] text-gray-500 text-center pb-6">
                    Para cambiar el encuadre de la portada, usa el control «Encuadrar» en tu perfil público.
                </p>
            </div>

            {/* ── Player Modal ───────────────────────────────────────────── */}
            {playerOpen && selected && (
                <>
                    <div
                        className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200"
                        onClick={() => setPlayerOpen(false)}
                    />
                    <div className="fixed inset-4 md:inset-10 z-50 flex flex-col rounded-2xl overflow-hidden bg-[#0d0e12] border border-white/10 shadow-2xl animate-in zoom-in-95 fade-in duration-200">
                        {/* Modal header */}
                        <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 shrink-0">
                            <div className="min-w-0">
                                <p className="text-sm font-bold text-white truncate">{selected.title || 'Sin título'}</p>
                                <p className="text-[10px] text-white/40">{formatBytes(selected.bytes)} · {timeAgo(selected.created_at)}</p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                                {/* Prev / Next */}
                                {files.length > 1 && (
                                    <div className="flex items-center gap-1">
                                        {files.map((f) => (
                                            <button
                                                key={f.id}
                                                type="button"
                                                onClick={() => setSelectedId(f.id)}
                                                title={f.title || 'Sin título'}
                                                className={`w-2 h-2 rounded-full transition-all ${f.id === selected.id ? 'bg-[var(--admin-p)] scale-125' : 'bg-white/20 hover:bg-white/40'}`}
                                            />
                                        ))}
                                    </div>
                                )}
                                <button
                                    type="button"
                                    title="Eliminar archivo (R2)"
                                    disabled={!!deletingId}
                                    onClick={() => selected && void removeFile(selected.id)}
                                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-red-600/80 flex items-center justify-center text-white/70 hover:text-white transition-colors disabled:opacity-40"
                                >
                                    {deletingId === selected?.id ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Trash2 className="w-4 h-4" />
                                    )}
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setPlayerOpen(false)}
                                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white/70 hover:text-white transition-colors text-sm font-bold"
                                >
                                    ✕
                                </button>
                            </div>
                        </div>

                        {selected.description ? (
                            <p className="px-5 py-2.5 text-xs text-white/65 border-b border-white/10 line-clamp-4 whitespace-pre-wrap">
                                {selected.description}
                            </p>
                        ) : null}

                        <div className="flex flex-wrap items-center gap-2 px-5 py-2.5 border-b border-white/10 bg-[#0a0b0e]">
                            <button
                                type="button"
                                disabled={videoReactionBusy}
                                onClick={() => void setVideoReaction('smile')}
                                className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold transition-colors ${
                                    videoReactions.my_reaction === 'smile'
                                        ? 'bg-[color:color-mix(in_srgb,var(--admin-p)_28%,transparent)] text-white/90 ring-1 ring-[color:color-mix(in_srgb,var(--admin-p)_45%,transparent)]'
                                        : 'bg-white/10 text-white/85 hover:bg-white/15'
                                }`}
                            >
                                {videoReactionBusy ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Heart
                                        className={`w-4 h-4 ${videoReactions.my_reaction === 'smile' ? 'fill-current' : ''}`}
                                    />
                                )}
                                {videoReactions.smile_count}
                            </button>
                            <button
                                type="button"
                                onClick={() => shareSelected()}
                                className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-white/85 hover:bg-white/15"
                            >
                                <Share2 className="w-4 h-4" />
                                Compartir
                            </button>
                            {profileUserId ? (
                                <span className="text-[10px] text-white/30 ml-auto hidden sm:inline">
                                    Perfil:{' '}
                                    <Link className="underline hover:text-white/50" href={`/perfil/${profileUserId}`}>
                                        /perfil/{profileUserId.slice(0, 8)}…
                                    </Link>
                                </span>
                            ) : null}
                        </div>

                        {/* Player area */}
                        <div className="flex-1 bg-black flex items-center justify-center overflow-hidden">
                            {isAudioMedia(selected.content_type, selected.public_url) ? (
                                <div className="flex flex-col items-center gap-5 px-6">
                                    <div className="w-24 h-24 rounded-3xl bg-emerald-500/15 flex items-center justify-center">
                                        <Music className="w-12 h-12 text-emerald-400" />
                                    </div>
                                    <p className="text-white font-semibold text-center">{selected.title || 'Audio'}</p>
                                    <audio
                                        key={selected.id}
                                        controls
                                        autoPlay
                                        className="w-full max-w-md"
                                        src={selected.public_url}
                                        preload="metadata"
                                    />
                                </div>
                            ) : (
                                <video
                                    key={selected.id}
                                    controls
                                    autoPlay
                                    className="w-full h-full object-contain"
                                    src={selected.public_url}
                                    preload="metadata"
                                    playsInline
                                />
                            )}
                        </div>

                        {/* Bottom playlist strip */}
                        {files.length > 1 && (
                            <div className="flex gap-2 px-4 py-3 border-t border-white/10 overflow-x-auto shrink-0">
                                {files.map((f) => {
                                    const isActive = selected.id === f.id;
                                    const isAud = isAudioMedia(f.content_type, f.public_url);
                                    return (
                                        <button
                                            key={f.id}
                                            type="button"
                                            onClick={() => setSelectedId(f.id)}
                                            className={`shrink-0 flex flex-col rounded-xl overflow-hidden w-[120px] border transition-all ${isActive ? 'border-[color:var(--admin-p)] shadow-lg' : 'border-white/10 hover:border-white/25'}`}
                                        >
                                            {isAud ? (
                                                <div className="w-full aspect-video bg-emerald-900/20 flex items-center justify-center">
                                                    <Music className="w-5 h-5 text-emerald-400" />
                                                </div>
                                            ) : (
                                                <div className="w-full aspect-video bg-black relative overflow-hidden">
                                                    {f.thumbnail_url ? (
                                                        <img src={f.thumbnail_url} alt="" className="w-full h-full object-cover" />
                                                    ) : (
                                                        <video
                                                            src={`${f.public_url}#t=0.5`}
                                                            className="w-full h-full object-cover"
                                                            preload="metadata"
                                                            muted
                                                        />
                                                    )}
                                                    {isActive && (
                                                        <div className="absolute inset-0 bg-[var(--admin-p)]/20 flex items-center justify-center">
                                                            <Play className="w-4 h-4 text-white" />
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                            <div className="px-2 py-1.5 bg-[#12141a]">
                                                <p className="text-[10px] text-white/70 truncate leading-tight">{f.title || 'Sin título'}</p>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </>
            )}

            {/* ── Modal de Identidad del Canal ────────────────────────── */}
            {isEditingIdentity && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-300">
                    <div className="w-full max-w-md bg-white rounded-3xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-300">
                        <div className="p-6">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-xl font-black text-gray-900 uppercase tracking-tight">Editar Canal</h3>
                                <button
                                    onClick={() => setIsEditingIdentity(false)}
                                    className="w-10 h-10 rounded-full hover:bg-gray-100 flex items-center justify-center text-gray-400"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="space-y-6">
                                {/* Avatar Upload */}
                                <div className="flex flex-col items-center gap-3">
                                    <div className="relative group">
                                        <div className="w-24 h-24 rounded-full bg-gray-100 overflow-hidden border-2 border-gray-100 shadow-md">
                                            {canalAvatarUrl ? (
                                                <img src={canalAvatarUrl} alt="" className="w-full h-full object-cover" />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center text-gray-300">
                                                    <User className="w-10 h-10" />
                                                </div>
                                            )}
                                        </div>
                                        <label className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 rounded-full cursor-pointer transition-opacity">
                                            <Camera className="w-6 h-6 text-white" />
                                            <input
                                                type="file"
                                                accept="image/*"
                                                className="hidden"
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f) void handleCanalAvatarUpload(f);
                                                }}
                                            />
                                        </label>
                                    </div>
                                    <p className="text-[10px] font-black uppercase text-gray-400 tracking-widest">Logo del canal</p>
                                </div>

                                {/* Channel Name */}
                                <div className="space-y-2">
                                    <label className="text-[10px] font-black uppercase text-gray-500 tracking-widest px-1">Nombre del Canal</label>
                                    <input
                                        type="text"
                                        value={canalName}
                                        onChange={(e) => setCanalName(e.target.value)}
                                        placeholder="Escribe el nombre de tu marca..."
                                        className="w-full px-4 py-3 rounded-2xl bg-gray-50 border border-gray-200 focus:outline-none focus:border-[var(--admin-p)] focus:ring-2 focus:ring-[var(--admin-p)]/20 transition-all font-medium text-gray-900"
                                    />
                                    <p className="text-[9px] text-gray-400 px-1 italic">Este nombre aparecerá en la cabecera e información del video.</p>
                                </div>

                                {/* ── Suscripción del Canal ── */}
                                <div className="rounded-2xl border border-gray-100 bg-gray-50/60 p-4 space-y-3">
                                    <div className="flex items-center gap-2">
                                        <Sparkles className="w-4 h-4 text-amber-500" />
                                        <p className="text-xs font-black text-gray-800">Suscripción al Canal</p>
                                    </div>

                                    {/* Modo derivado del perfil */}
                                    {canalSubMode === 'none' && (
                                        <div className="rounded-xl bg-gray-100 p-3 text-center">
                                            <p className="text-xs text-gray-500">Sin suscripción activa.</p>
                                            <a href="/dashboard/perfil" className="text-xs font-bold text-[var(--admin-p)] hover:underline mt-0.5 block">
                                                Activarla en Editar Perfil →
                                            </a>
                                        </div>
                                    )}

                                    {canalSubMode === 'profile_only' && (
                                        <div className="rounded-xl bg-violet-50 border border-violet-100 p-3 text-center">
                                            <p className="text-xs text-violet-700">Solo suscripción de perfil activa.</p>
                                            <a href="/dashboard/perfil" className="text-xs font-bold text-violet-600 hover:underline mt-0.5 block">
                                                Cambiar modo en Editar Perfil →
                                            </a>
                                        </div>
                                    )}

                                    {canalSubMode === 'unified' && (
                                        <div className="rounded-xl adm-surface p-3">
                                            <div className="flex items-center gap-1.5 mb-1">
                                                <Zap className="w-4 w-4 text-[var(--admin-p)]" />
                                                <p className="text-xs font-black text-[var(--admin-p)]">Precio Unificado activo</p>
                                            </div>
                                            <p className="text-[11px] adm-text-ink leading-snug">
                                                Un pago cubre perfil y canal. Los precios se gestionan desde Editar Perfil.
                                            </p>
                                            <a href="/dashboard/perfil" className="text-xs font-bold text-[var(--admin-p)] hover:underline mt-1.5 block">
                                                Ver precios en Editar Perfil →
                                            </a>
                                        </div>
                                    )}

                                    {(canalSubMode === 'canal_only' || canalSubMode === 'separate') && (
                                        <div className="space-y-3">
                                            <div className="flex items-center gap-1.5">
                                                <Tv2 className="w-3.5 h-3.5 text-blue-600" />
                                                <p className="text-[10px] font-black text-blue-700 uppercase tracking-widest">
                                                    {canalSubMode === 'separate' ? 'Precio exclusivo del canal' : 'Precios del canal'}
                                                </p>
                                            </div>
                                            <div className="grid grid-cols-2 gap-2">
                                                {([
                                                    { label: '1 día', val: canalSubPriceDaily, set: setCanalSubPriceDaily },
                                                    { label: '1 semana', val: canalSubPriceWeekly, set: setCanalSubPriceWeekly },
                                                    { label: '1 mes', val: canalSubPriceMonthly, set: setCanalSubPriceMonthly },
                                                    { label: '6 meses', val: canalSubPriceSixMonths, set: setCanalSubPriceSixMonths },
                                                ]).map(({ label, val, set }) => (
                                                    <div key={label}>
                                                        <label className="block text-[10px] font-semibold text-gray-500 mb-1">{label}</label>
                                                        <div className="relative">
                                                            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 text-xs font-bold">$</span>
                                                            <input
                                                                type="number" min="0" step="0.01"
                                                                value={val}
                                                                onChange={(e) => set(e.target.value)}
                                                                placeholder="—"
                                                                className="w-full pl-6 pr-2 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200"
                                                            />
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                            <div>
                                                <label className="block text-[10px] font-semibold text-gray-500 mb-1">Beneficios para suscriptores</label>
                                                <textarea
                                                    value={canalSubBenefits}
                                                    onChange={(e) => setCanalSubBenefits(e.target.value)}
                                                    rows={2} maxLength={2000}
                                                    placeholder="Ej: Videos exclusivos, contenido anticipado..."
                                                    className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:ring-2 focus:ring-blue-200 resize-none"
                                                />
                                            </div>
                                            {canalSubError && (
                                                <p className="text-[10px] text-red-600 font-medium">{canalSubError}</p>
                                            )}
                                            <button
                                                type="button"
                                                disabled={canalSubSaving}
                                                onClick={async () => {
                                                    if (!token || !managedChannelId) return;
                                                    const hasCanalPrice = [canalSubPriceDaily, canalSubPriceWeekly, canalSubPriceMonthly, canalSubPriceSixMonths].some(p => p !== '' && Number(p) > 0);
                                                    if (!hasCanalPrice) { setCanalSubError('Configura al menos un precio.'); return; }
                                                    setCanalSubSaving(true); setCanalSubError('');
                                                    try {
                                                        const res = await fetch(`/api/creator-channels/${encodeURIComponent(managedChannelId)}`, {
                                                            method: 'PATCH',
                                                            headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                                                            body: JSON.stringify({
                                                                subscription_mode: canalSubMode,
                                                                canal_subscription_benefits: canalSubBenefits,
                                                                canal_subscription_price_daily: canalSubPriceDaily,
                                                                canal_subscription_price_weekly: canalSubPriceWeekly,
                                                                canal_subscription_price_monthly: canalSubPriceMonthly,
                                                                canal_subscription_price_six_months: canalSubPriceSixMonths,
                                                            }),
                                                        });
                                                        const d = await res.json().catch(() => ({}));
                                                        if (!res.ok) { setCanalSubError(d.error || 'Error al guardar'); return; }
                                                        setCanalSubSaved(true);
                                                        setTimeout(() => setCanalSubSaved(false), 3000);
                                                        await refreshChannelList(token, managedChannelId);
                                                    } catch { setCanalSubError('Error de red'); }
                                                    finally { setCanalSubSaving(false); }
                                                }}
                                                className="w-full flex items-center justify-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold px-4 py-2.5 text-xs transition-colors"
                                            >
                                                {canalSubSaving ? <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Guardando...</> :
                                                 canalSubSaved ? <><CheckCircle className="w-3.5 h-3.5" /> ¡Guardado!</> :
                                                 <><Tv2 className="w-3.5 h-3.5" /> Guardar precios del canal</>}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mt-8 flex gap-3">
                                <button
                                    onClick={() => setIsEditingIdentity(false)}
                                    className="flex-1 h-12 rounded-2xl bg-gray-100 text-gray-900 font-bold hover:bg-gray-200 transition-colors"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={handleIdentitySave}
                                    disabled={savingIdentity}
                                    className="flex-[2] h-12 rounded-2xl gom-accent-bg font-bold disabled:opacity-50 transition-all shadow-lg"
                                >
                                    {savingIdentity ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : 'Guardar Cambios'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function CanalVideosPage() {
    return (
        <Suspense
            fallback={
                <div className="flex min-h-[40vh] items-center justify-center">
                    <Loader2 className="h-10 w-10 animate-spin text-violet-600" />
                </div>
            }
        >
            <CanalVideosInner />
        </Suspense>
    );
}
