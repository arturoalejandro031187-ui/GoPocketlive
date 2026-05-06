'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import {
    HardDrive,
    Upload,
    Trash2,
    Copy,
    Loader2,
    Sparkles,
    AlertCircle,
    Wallet,
    Share2,
    X,
    ChevronRight,
    Film,
    CalendarClock,
    CheckCircle2,
    RefreshCw,
    Clock,
    Zap,
    ShieldCheck,
    Image as ImageIcon,
    Music,
    Globe,
    Lock,
    Users,
} from 'lucide-react';
import type { VideoStoragePlan } from '@/lib/storage/videoStorageCatalog';
import { VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES, GB } from '@/lib/storage/videoStorageCatalog';

function formatBytes(n: number): string {
    if (!Number.isFinite(n) || n <= 0) return '0 B';
    const u = ['B', 'KB', 'MB', 'GB', 'TB'];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < u.length - 1) {
        v /= 1024;
        i++;
    }
    const dec = i >= 4 && v < 100 ? 1 : i >= 3 ? 2 : 1;
    return `${v < 10 && i > 0 ? v.toFixed(dec) : Math.round(v)} ${u[i]}`;
}

const mxn = new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 });

function putFileWithProgress(
    uploadUrl: string,
    file: File,
    contentType: string,
    onProgress: (pct: number) => void,
): Promise<void> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', uploadUrl);
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable) onProgress(Math.min(100, Math.round((100 * e.loaded) / e.total)));
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                onProgress(100);
                resolve();
            } else reject(new Error(xhr.statusText || String(xhr.status)));
        };
        xhr.onerror = () => reject(new Error('Red'));
        xhr.send(file);
    });
}

interface CreatorChannelOption {
    id: string;
    display_name: string | null;
    slug: string;
    is_default?: boolean;
}

interface VideoFileRow {
    id: string;
    channel_id?: string | null;
    title: string | null;
    public_url: string;
    bytes: number;
    content_type: string | null;
    created_at: string;
    description?: string | null;
    thumbnail_url?: string | null;
    like_count?: number | null;
    visibility?: string | null;
}

function isAudioMedia(ct: string | null, url: string): boolean {
    const c = (ct || '').toLowerCase();
    if (c.startsWith('audio/')) return true;
    if (/\.(mp3|m4a|aac|wav|flac|opus|ogg)(\?|#|$)/i.test(url) && !/\.ogv(\?|#|$)/i.test(url)) return true;
    return false;
}

interface VideoSubscription {
    id: string;
    plan_id: string;
    plan_name: string;
    quota_bytes: number;
    price_mxn: number;
    created_at: string;
    expires_at: string;
    active: boolean;
    days_remaining: number;
}

export default function AlmacenVideosPage() {
    const [token, setToken] = useState<string | null>(null);
    const [userId, setUserId] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [err, setErr] = useState<string | null>(null);
    const [quotaBytes, setQuotaBytes] = useState(0);
    const [usedBytes, setUsedBytes] = useState(0);
    const [freeTierBytes, setFreeTierBytes] = useState(0);
    const [files, setFiles] = useState<VideoFileRow[]>([]);
    const [plans, setPlans] = useState<VideoStoragePlan[]>([]);
    const [recommendedId, setRecommendedId] = useState<string | null>(null);
    const [pocketBalance, setPocketBalance] = useState<number | null>(null);
    const [uploadPct, setUploadPct] = useState(0);
    const [uploadPhase, setUploadPhase] = useState<'idle' | 'init' | 'put' | 'complete'>('idle');
    const [purchaseId, setPurchaseId] = useState<string | null>(null);
    const [optionalTitle, setOptionalTitle] = useState('');
    const [optionalDescription, setOptionalDescription] = useState('');
    const [thumbFile, setThumbFile] = useState<File | null>(null);
    const [thumbPreview, setThumbPreview] = useState<string | null>(null);
    const [publishFile, setPublishFile] = useState<VideoFileRow | null>(null);
    const [publishBody, setPublishBody] = useState('');
    const [publishBusy, setPublishBusy] = useState(false);
    const [subscriptions, setSubscriptions] = useState<VideoSubscription[]>([]);
    type Visibility = 'public' | 'subscribers' | 'private';
    const [uploadVisibility, setUploadVisibility] = useState<Visibility>('public');
    const [publishVisibility, setPublishVisibility] = useState<Visibility>('public');
    const [creatorChannels, setCreatorChannels] = useState<CreatorChannelOption[]>([]);
    const [uploadChannelId, setUploadChannelId] = useState<string | null>(null);

    const authHeaders = useCallback(() => {
        if (!token) return null;
        return { Authorization: `Bearer ${token}` } as Record<string, string>;
    }, [token]);

    const load = useCallback(async () => {
        const h = authHeaders();
        if (!h) {
            setLoading(false);
            return;
        }
        setErr(null);
        const res = await fetch('/api/storage/video', { headers: h });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            setErr(data.error || 'Error al cargar');
            setLoading(false);
            return;
        }
        setQuotaBytes(data.storage?.quota_bytes ?? 0);
        setUsedBytes(data.storage?.used_bytes ?? 0);
        setFreeTierBytes(data.storage?.free_tier_bytes ?? 0);
        setFiles(data.files || []);
        setPlans(data.plans || []);
        setSubscriptions(data.subscriptions || []);
        setRecommendedId(typeof data.recommended_plan_id === 'string' ? data.recommended_plan_id : null);
        setPocketBalance(typeof data.pocket_balance_mxn === 'number' ? data.pocket_balance_mxn : null);

        const chRes = await fetch('/api/creator-channels', { headers: h });
        const chJson = await chRes.json().catch(() => ({}));
        const list = Array.isArray(chJson.channels) ? (chJson.channels as CreatorChannelOption[]) : [];
        setCreatorChannels(list);
        setUploadChannelId((prev) => {
            let fromUrl: string | null = null;
            if (typeof window !== 'undefined') {
                try {
                    fromUrl = new URLSearchParams(window.location.search).get('channel');
                } catch {
                    fromUrl = null;
                }
            }
            if (fromUrl && list.some((c) => c.id === fromUrl)) return fromUrl;
            if (prev && list.some((c) => c.id === prev)) return prev;
            const def = list.find((c) => c.is_default);
            return def?.id ?? list[0]?.id ?? null;
        });

        setLoading(false);
    }, [authHeaders]);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setToken(data.session?.access_token ?? null);
            setUserId(data.session?.user?.id ?? null);
        });
        const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
            setToken(session?.access_token ?? null);
            setUserId(session?.user?.id ?? null);
        });
        return () => sub.subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) {
            setLoading(false);
            return;
        }
        void load();
    }, [token, load]);

    async function onPickFile(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file || !token || !userId) return;
        const h = authHeaders();
        if (!h) return;

        setErr(null);
        setUploadPct(0);
        setUploadPhase('init');
        try {
            let thumbnail_url: string | undefined;
            let thumbnail_r2_key: string | undefined;
            if (thumbFile) {
                const fd = new FormData();
                fd.append('file', thumbFile);
                fd.append('folder', `user-videos/${userId}/thumbs`);
                const upRes = await fetch('/api/upload', {
                    method: 'POST',
                    headers: { Authorization: `Bearer ${token}` },
                    body: fd,
                });
                const upJson = await upRes.json().catch(() => ({}));
                if (!upRes.ok || !upJson.url) {
                    setErr(upJson.error || 'No se pudo subir la miniatura (imagen)');
                    setUploadPhase('idle');
                    return;
                }
                thumbnail_url = upJson.url as string;
                thumbnail_r2_key = typeof upJson.key === 'string' ? upJson.key : undefined;
            }

            const initRes = await fetch('/api/storage/video/init', {
                method: 'POST',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    filename: file.name,
                    mimeType: file.type || 'video/mp4',
                    size: file.size,
                    ...(uploadChannelId ? { channelId: uploadChannelId } : {}),
                }),
            });
            const initJson = await initRes.json().catch(() => ({}));
            if (!initRes.ok) {
                setErr(initJson.error || 'No se pudo iniciar la subida');
                setUploadPhase('idle');
                return;
            }

            setUploadPhase('put');
            setUploadPct(0);
            const ct = initJson.contentType || file.type || 'video/mp4';
            await putFileWithProgress(initJson.uploadUrl, file, ct, setUploadPct);

            setUploadPhase('complete');
            const doneRes = await fetch('/api/storage/video/complete', {
                method: 'POST',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    key: initJson.key,
                    title: optionalTitle.trim() || undefined,
                    description: optionalDescription.trim() || undefined,
                    thumbnail_url,
                    thumbnail_r2_key,
                    visibility: uploadVisibility,
                    ...(typeof initJson.channelId === 'string' && initJson.channelId
                        ? { channelId: initJson.channelId }
                        : {}),
                }),
            });
            const doneJson = await doneRes.json().catch(() => ({}));
            if (!doneRes.ok) {
                setErr(doneJson.error || 'No se pudo registrar el vídeo');
                setUploadPhase('idle');
                return;
            }

            setOptionalTitle('');
            setOptionalDescription('');
            setThumbFile(null);
            setUploadVisibility('public');
            if (thumbPreview) {
                URL.revokeObjectURL(thumbPreview);
                setThumbPreview(null);
            }
            setUploadPhase('idle');
            setUploadPct(0);
            await load();
        } catch {
            setErr('Error de red o subida interrumpida');
            setUploadPhase('idle');
            setUploadPct(0);
        }
    }

    async function buyPlan(planId: string) {
        const h = authHeaders();
        if (!h) return;
        setPurchaseId(planId);
        setErr(null);
        try {
            const res = await fetch('/api/storage/video/purchase', {
                method: 'POST',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify({ plan_id: planId }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(data.error || 'No se pudo comprar');
                setPurchaseId(null);
                return;
            }
            await load();
        } catch {
            setErr('Error de red');
        }
        setPurchaseId(null);
    }

    async function removeFile(id: string) {
        if (!confirm('¿Eliminar este vídeo del almacén? Se borrará el archivo en la nube.')) return;
        const h = authHeaders();
        if (!h) return;
        setErr(null);
        const res = await fetch(`/api/storage/video/${id}`, { method: 'DELETE', headers: h });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
            setErr(data.error || 'No se pudo eliminar');
            return;
        }
        await load();
    }

    async function submitPublish() {
        if (!publishFile || !token) return;
        const h = authHeaders();
        if (!h) return;
        setPublishBusy(true);
        setErr(null);
        try {
            const res = await fetch('/api/storage/video/publish', {
                method: 'POST',
                headers: { ...h, 'Content-Type': 'application/json' },
                body: JSON.stringify({ file_id: publishFile.id, body: publishBody, visibility: publishVisibility }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(data.error || 'No se pudo publicar');
                setPublishBusy(false);
                return;
            }
            setPublishFile(null);
            setPublishBody('');
            setPublishVisibility('public');
        } catch {
            setErr('Error de red');
        }
        setPublishBusy(false);
    }

    const pct = quotaBytes > 0 ? Math.min(100, Math.round((usedBytes / quotaBytes) * 100)) : 0;
    const remaining = Math.max(0, quotaBytes - usedBytes);
    const profileHref = userId ? `/perfil/${userId}` : '/dashboard';

    if (!token && !loading) {
        return (
            <div className="min-h-[60vh] mx-auto max-w-lg px-4 py-16 text-center">
                <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-violet-100 ring-1 ring-violet-200">
                    <HardDrive className="h-10 w-10 text-violet-600" />
                </div>
                <h1 className="text-2xl font-black text-gray-900">Almacén profesional de vídeo</h1>
                <p className="mt-3 text-sm leading-relaxed text-gray-600">
                    Sube archivos pesados a la nube, paga con PocketCash y publícalos en tu perfil como cualquier vídeo del feed.
                </p>
                <Link
                    href="/login"
                    className="mt-8 inline-flex items-center gap-2 rounded-xl bg-violet-600 px-6 py-3 text-sm font-black text-white shadow-md hover:bg-violet-700"
                >
                    Iniciar sesión
                    <ChevronRight className="h-4 w-4" />
                </Link>
            </div>
        );
    }

    return (
        <div className="min-h-full bg-[#F0F2F5] pb-12">
            <div className="mx-auto max-w-5xl px-4 py-8">
                <header className="mb-8">
                    {/* Top row: Title + Actions */}
                    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] adm-text">Solo para archivos pesados</span>
                                <span className="h-1 w-1 rounded-full bg-gray-300" />
                                <span className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Almacenamiento Profesional</span>
                            </div>
                            <h1 className="flex flex-wrap items-center gap-3 text-3xl font-black tracking-tight text-gray-900 md:text-4xl">
                                Almacén de Video
                                <span className="inline-flex items-center gap-1.5 rounded-full gom-accent-bg-soft px-3 py-1 text-sm font-bold adm-text ring-1 ring-[color:var(--admin-p-border)]">
                                    <Film className="h-4 w-4" /> Más de 300 MB
                                </span>
                            </h1>
                            <p className="mt-3 max-w-2xl text-sm leading-relaxed text-gray-500">
                                Espacio dedicado para videos <strong className="text-gray-800">ultra-pesados</strong> que no caben en una publicación normal: documentales, masterclasses, series y contenido extenso. Se paga con tu <span className="font-semibold text-gray-800">PocketCash (MXN)</span> — no usa GoCoins.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0 pt-1">
                            <Link
                                href="/dashboard/pagos"
                                className="inline-flex items-center gap-2 rounded-xl gom-accent-bg px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors"
                            >
                                <Wallet className="h-4 w-4" />
                                Recargar PocketCash
                            </Link>
                            <Link
                                href={profileHref}
                                className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-bold text-gray-700 shadow-sm hover:bg-gray-50 transition-colors"
                            >
                                <Share2 className="h-4 w-4 text-gray-500" />
                                Ver mi perfil
                            </Link>
                        </div>
                    </div>

                    {/* Info callout: explica diferencia vs post */}
                    <div className="mt-5 grid gap-3 sm:grid-cols-2">
                        <div className="flex items-start gap-3 rounded-2xl border border-emerald-100 bg-emerald-50 px-4 py-3.5">
                            <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600" />
                            <div>
                                <p className="text-xs font-black text-emerald-800">Videos en publicaciones — Gratis, sin contar aquí</p>
                                <p className="mt-0.5 text-[11px] text-emerald-700 leading-snug">
                                    Los videos que subes en tus posts normales (hasta <strong>300 MB</strong>) <strong>no consumen</strong> ni un byte del almacenamiento contratado. Están completamente separados.
                                </p>
                            </div>
                        </div>
                        <div className="flex items-start gap-3 rounded-2xl adm-surface px-4 py-3.5">
                            <HardDrive className="mt-0.5 h-5 w-5 shrink-0 adm-text" />
                            <div>
                                <p className="text-xs font-black adm-text">Este Almacén — Para videos que superan los 300 MB</p>
                                <p className="mt-0.5 text-[11px] adm-text-ink leading-snug">
                                    Solo los archivos subidos <strong>desde esta herramienta</strong> cuentan en tu cuota contratada. Ideal para videos de <strong>más de 300 MB</strong> o duraciones de horas.
                                </p>
                            </div>
                        </div>
                    </div>
                </header>

                {err && (
                    <div className="mb-6 flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        {err}
                    </div>
                )}

                {loading ? (
                    <div className="flex justify-center py-24">
                        <Loader2 className="h-12 w-12 animate-spin adm-icon" />
                    </div>
                ) : (
                    <div className="space-y-10">
                        {/* Alerta de cuota excedida por vencimiento */}
                        {usedBytes > quotaBytes && quotaBytes > 0 && (
                            <div className="flex items-start gap-3 rounded-xl border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-900 shadow-sm">
                                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                                <div>
                                    <p className="font-black">Suscripción vencida — nuevas subidas bloqueadas</p>
                                    <p className="mt-1 text-xs text-red-700">
                                        Tus videos están seguros en la nube, pero estás usando <strong>{formatBytes(usedBytes)}</strong> con solo{' '}
                                        <strong>{formatBytes(quotaBytes)}</strong> disponibles. Renueva un plan para continuar subiendo contenido.
                                    </p>
                                </div>
                            </div>
                        )}

                        <section className="grid gap-5 lg:grid-cols-5">
                            {/* Card: Uso de Cuota & PocketCash */}
                            <div className="lg:col-span-2 flex flex-col gap-5">
                                <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm">
                                    <div className="flex items-center justify-between mb-4">
                                        <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Estado de Almacenamiento</p>
                                        <HardDrive className="h-4 w-4 text-gray-300" />
                                    </div>
                                    
                                    <div className="flex items-baseline gap-1">
                                        <p className="text-3xl font-black tabular-nums text-gray-900">
                                            {formatBytes(usedBytes)}
                                        </p>
                                        <p className="text-sm font-bold text-gray-400">de {formatBytes(quotaBytes)}</p>
                                    </div>
                                    
                                    <div className="mt-4 flex items-center justify-between text-[11px] font-bold">
                                        <span className={remaining < GB(1) ? 'text-red-500' : 'text-emerald-600'}>
                                            {formatBytes(remaining)} disponibles
                                        </span>
                                        <span className="text-gray-400">{pct}% usado</span>
                                    </div>

                                    <div className="mt-3 relative h-2.5 w-full overflow-hidden rounded-full bg-gray-100">
                                        <div
                                            className="h-full rounded-full adm-progress-fill transition-all duration-700 ease-out"
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </div>

                                {pocketBalance !== null && (
                                    <div className="rounded-2xl border border-gray-100 bg-white p-6 shadow-sm overflow-hidden relative group">
                                        <div className="absolute top-0 right-0 p-4 opacity-5 group-hover:opacity-10 transition-opacity">
                                            <Wallet className="h-20 w-20 adm-text -rotate-12 translate-x-4 -translate-y-4" />
                                        </div>
                                        
                                        <div className="relative z-10">
                                            <div className="flex items-center gap-2 mb-2">
                                                <div className="h-1.5 w-1.5 rounded-full gom-accent-bg animate-pulse" />
                                                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Fondo Disponibles</p>
                                            </div>
                                            <div className="flex items-center justify-between">
                                                <p className="text-3xl font-black text-gray-900 tracking-tight">
                                                    {mxn.format(pocketBalance)}
                                                    <span className="text-xs font-bold text-gray-400 ml-1.5 uppercase tracking-tighter">PocketCash</span>
                                                </p>
                                                <div className="h-10 w-10 flex items-center justify-center rounded-xl gom-accent-bg-soft adm-text">
                                                    <Wallet className="h-5 w-5" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            <div className="lg:col-span-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                                <div className="flex flex-col gap-3">
                                    <div className="flex flex-wrap items-center justify-between gap-3">
                                        <h2 className="flex items-center gap-2 text-sm font-black uppercase tracking-widest text-gray-800">
                                            <Upload className="h-4 w-4 adm-text" />
                                            Subir vídeo
                                        </h2>
                                        {uploadPhase !== 'idle' && (
                                            <span className="text-[10px] font-bold uppercase adm-text">
                                                {uploadPhase === 'init' && 'Preparando…'}
                                                {uploadPhase === 'put' && 'Subiendo…'}
                                                {uploadPhase === 'complete' && 'Registrando…'}
                                            </span>
                                        )}
                                    </div>
                                    {creatorChannels.length > 0 && (
                                        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-violet-100 bg-violet-50/50 px-3 py-2">
                                            <label className="text-[10px] font-bold uppercase tracking-wider text-violet-700">
                                                Canal destino (R2)
                                            </label>
                                            <select
                                                value={uploadChannelId || ''}
                                                onChange={(e) => setUploadChannelId(e.target.value || null)}
                                                disabled={uploadPhase !== 'idle'}
                                                className="rounded-lg border border-gray-200 bg-white px-2 py-1.5 text-xs font-semibold text-gray-800 adm-input"
                                            >
                                                {creatorChannels.map((c) => (
                                                    <option key={c.id} value={c.id}>
                                                        {c.display_name?.trim() || c.slug}
                                                        {c.is_default ? ' (principal)' : ''}
                                                    </option>
                                                ))}
                                            </select>
                                            <Link
                                                href={(() => {
                                                    const id = uploadChannelId || creatorChannels[0]?.id;
                                                    return id
                                                        ? `/dashboard/canal-videos?channel=${encodeURIComponent(id)}`
                                                        : '/dashboard/canal-videos';
                                                })()}
                                                className="text-[11px] font-bold adm-text hover:underline"
                                            >
                                                Gestionar este canal
                                            </Link>
                                        </div>
                                    )}
                                </div>
                                <label className="mt-2 block text-xs font-medium text-gray-600">Título (opcional)</label>
                                <input
                                    value={optionalTitle}
                                    onChange={(e) => setOptionalTitle(e.target.value)}
                                    placeholder="Ej. Promo verano — master cut"
                                    disabled={uploadPhase !== 'idle'}
                                    className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-inner adm-input disabled:bg-gray-100"
                                />
                                <label className="mt-4 block text-xs font-medium text-gray-600">Descripción breve (opcional)</label>
                                <textarea
                                    value={optionalDescription}
                                    onChange={(e) => setOptionalDescription(e.target.value)}
                                    placeholder="Texto corto para tu canal (como en YouTube). Se guarda con el vídeo."
                                    rows={3}
                                    maxLength={2000}
                                    disabled={uploadPhase !== 'idle'}
                                    className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 text-sm text-gray-900 placeholder-gray-400 shadow-inner adm-input disabled:bg-gray-100 resize-y min-h-[72px]"
                                />
                                <div className="mt-4">
                                    <p className="text-xs font-medium text-gray-600 mb-2">Miniatura / portada del vídeo (opcional)</p>
                                    <p className="text-[11px] text-gray-500 mb-2">Se guarda en R2 con el archivo hasta que borres el vídeo. Recomendado 1280×720, JPG o PNG.</p>
                                    <div className="flex flex-wrap items-start gap-3">
                                        <label
                                            className={`flex flex-1 min-w-[180px] min-h-[120px] max-w-[320px] cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed adm-dropzone px-3 py-3 transition-colors ${uploadPhase !== 'idle' ? 'opacity-50 pointer-events-none' : ''}`}
                                        >
                                            {thumbPreview ? (
                                                <img src={thumbPreview} alt="" className="h-40 sm:h-44 w-full object-cover rounded-lg" />
                                            ) : (
                                                <>
                                                    <ImageIcon className="h-8 w-8 adm-text mb-1" />
                                                    <span className="text-[11px] font-semibold text-gray-700 text-center">Elegir imagen</span>
                                                </>
                                            )}
                                            <input
                                                type="file"
                                                accept="image/jpeg,image/png,image/webp,image/gif"
                                                className="hidden"
                                                disabled={uploadPhase !== 'idle'}
                                                onChange={(e) => {
                                                    const f = e.target.files?.[0];
                                                    e.target.value = '';
                                                    if (!f) return;
                                                    if (!f.type.startsWith('image/')) {
                                                        setErr('La miniatura debe ser una imagen');
                                                        return;
                                                    }
                                                    setThumbFile(f);
                                                    setThumbPreview((prev) => {
                                                        if (prev) URL.revokeObjectURL(prev);
                                                        return URL.createObjectURL(f);
                                                    });
                                                }}
                                            />
                                        </label>
                                        {thumbFile && (
                                            <button
                                                type="button"
                                                disabled={uploadPhase !== 'idle'}
                                                onClick={() => {
                                                    setThumbFile(null);
                                                    setThumbPreview((prev) => {
                                                        if (prev) URL.revokeObjectURL(prev);
                                                        return null;
                                                    });
                                                }}
                                                className="text-xs font-bold text-red-600 hover:text-red-700 px-2 py-1"
                                            >
                                                Quitar miniatura
                                            </button>
                                        )}
                                    </div>
                                </div>
                                <div className="mt-5">
                                    <p className="text-xs font-bold text-gray-700 mb-2.5">Visibilidad del vídeo</p>
                                    <div className="grid grid-cols-3 gap-2">
                                        {([
                                            { id: 'public' as const, Icon: Globe, label: 'Público', desc: 'Todos pueden verlo', color: 'adm-text', bg: 'gom-accent-bg-soft', ring: 'ring-[color:var(--admin-p)] border-[color:var(--admin-p)]' },
                                            { id: 'subscribers' as const, Icon: Users, label: 'Suscriptores', desc: 'Solo tus seguidores', color: 'text-blue-600', bg: 'bg-blue-50', ring: 'ring-blue-500 border-blue-500' },
                                            { id: 'private' as const, Icon: Lock, label: 'Privado', desc: 'Solo tú', color: 'text-gray-600', bg: 'bg-gray-100', ring: 'ring-gray-500 border-gray-500' },
                                        ] as const).map(({ id, Icon, label, desc, color, bg, ring }) => (
                                            <button
                                                key={id}
                                                type="button"
                                                disabled={uploadPhase !== 'idle'}
                                                onClick={() => setUploadVisibility(id)}
                                                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-center transition-all disabled:opacity-50 ${
                                                    uploadVisibility === id
                                                        ? `${ring} ${bg} shadow-sm`
                                                        : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                                                }`}
                                            >
                                                <div className={`flex h-8 w-8 items-center justify-center rounded-full ${uploadVisibility === id ? bg : 'bg-gray-100'}`}>
                                                    <Icon className={`h-4 w-4 ${uploadVisibility === id ? color : 'text-gray-400'}`} />
                                                </div>
                                                <span className={`text-[11px] font-black ${uploadVisibility === id ? color : 'text-gray-600'}`}>{label}</span>
                                                <span className="text-[9px] text-gray-400 leading-tight">{desc}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <label
                                    className={`mt-5 flex min-h-[160px] cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed transition-all ${
                                        uploadPhase === 'idle'
                                            ? 'adm-dropzone'
                                            : 'cursor-wait border-gray-200 bg-gray-50'
                                    }`}
                                >
                                    {uploadPhase === 'idle' ? (
                                        <>
                                            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl gom-accent-bg-soft ring-1 ring-[color:var(--admin-p-border)]">
                                                <Upload className="h-7 w-7 adm-text" />
                                            </div>
                                            <span className="text-sm font-bold text-gray-900">Arrastra o elige un archivo</span>
                                            <span className="mt-1 px-4 text-center text-[11px] text-gray-600">
                                                Hasta {formatBytes(VIDEO_STORAGE_MAX_SINGLE_FILE_BYTES)} por archivo · MP4, WEBM,
                                                MOV, M4V, OGG
                                            </span>
                                        </>
                                    ) : (
                                        <div className="w-full max-w-md px-6 py-4">
                                            <div className="mb-2 flex justify-between text-[11px] font-bold uppercase text-gray-600">
                                                <span>Progreso de subida</span>
                                                <span className="tabular-nums adm-text">{uploadPct}%</span>
                                            </div>
                                            <div className="h-3 overflow-hidden rounded-full bg-gray-100">
                                                <div
                                                    className="h-full rounded-full adm-progress-fill transition-[width] duration-150 ease-out"
                                                    style={{ width: `${uploadPct}%` }}
                                                />
                                            </div>
                                            <p className="mt-3 text-center text-xs text-gray-600">
                                                Subida directa a R2 (acelerada)
                                            </p>
                                        </div>
                                    )}
                                    <input
                                        type="file"
                                        accept="video/mp4,video/webm,video/quicktime,video/x-m4v,video/ogg"
                                        className="hidden"
                                        disabled={uploadPhase !== 'idle'}
                                        onChange={onPickFile}
                                    />
                                </label>
                            </div>
                        </section>

                        {/* ── Panel: Historial de Suscripciones ── */}
                        {subscriptions.length > 0 && (
                            <section className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                                <div className="flex items-center justify-between gap-3 px-6 py-4 border-b border-gray-100">
                                    <h2 className="flex items-center gap-2 font-black text-gray-900">
                                        <CalendarClock className="h-5 w-5 adm-text" />
                                        Mi Suscripción Activa
                                    </h2>
                                    <span className="text-xs text-gray-500 font-medium">
                                        {subscriptions.filter(s => s.active).length} plan{subscriptions.filter(s => s.active).length !== 1 ? 'es' : ''} activo{subscriptions.filter(s => s.active).length !== 1 ? 's' : ''}
                                    </span>
                                </div>

                                {/* Resumen de espacio acumulado activo */}
                                {subscriptions.some(s => s.active) && (
                                    <div className="px-6 py-4 bg-emerald-50 border-b border-emerald-100 flex flex-wrap items-center gap-4">
                                        <div>
                                            <p className="text-[10px] font-black uppercase tracking-widest text-emerald-700">Espacio Contratado</p>
                                            <p className="text-2xl font-black text-gray-900">
                                                {formatBytes(subscriptions.filter(s => s.active).reduce((acc, s) => acc + s.quota_bytes, 0))}
                                                <span className="text-sm font-medium text-gray-500 ml-1">acumulados activos</span>
                                            </p>
                                        </div>
                                        <div className="ml-auto">
                                            <p className="text-[10px] font-black uppercase tracking-widest text-gray-500">Ocupando actualmente</p>
                                            <p className="text-lg font-black text-gray-900">{formatBytes(usedBytes)} <span className="text-sm font-medium text-gray-400">de {formatBytes(quotaBytes)}</span></p>
                                        </div>
                                    </div>
                                )}

                                <ul className="divide-y divide-gray-100">
                                    {subscriptions.map((sub) => (
                                        <li key={sub.id} className="flex flex-wrap items-center gap-4 px-6 py-4">
                                            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${sub.active ? 'bg-emerald-100' : 'bg-gray-100'}`}>
                                                {sub.active
                                                    ? <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                                                    : <Clock className="h-5 w-5 text-gray-400" />
                                                }
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-gray-900 text-sm">{sub.plan_name}</p>
                                                <p className="text-xs text-gray-500 mt-0.5">
                                                    {formatBytes(sub.quota_bytes)} · {mxn.format(sub.price_mxn)} pagados el{' '}
                                                    {new Date(sub.created_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                </p>
                                            </div>
                                            <div className="text-right shrink-0">
                                                {sub.active ? (
                                                    <>
                                                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-black text-emerald-800">
                                                            ● Activo
                                                        </span>
                                                        <p className="mt-1 text-[11px] text-gray-500">
                                                            Vence el{' '}
                                                            <strong className={sub.days_remaining <= 5 ? 'text-red-600' : 'text-gray-700'}>
                                                                {new Date(sub.expires_at).toLocaleDateString('es-MX', { day: '2-digit', month: 'short', year: 'numeric' })}
                                                            </strong>
                                                            {sub.days_remaining <= 5 && (
                                                                <span className="ml-1 text-red-600 font-black">({sub.days_remaining}d)</span>
                                                            )}
                                                        </p>
                                                    </>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-0.5 text-[10px] font-bold text-gray-500">
                                                        Vencido
                                                    </span>
                                                )}
                                            </div>
                                            {(!sub.active || sub.days_remaining <= 7) && (
                                                <button
                                                    type="button"
                                                    disabled={!!purchaseId}
                                                    onClick={() => void buyPlan(sub.plan_id)}
                                                    className="flex items-center gap-1.5 rounded-lg gom-accent-bg px-3 py-2 text-xs font-black text-white disabled:opacity-50 shrink-0"
                                                >
                                                    <RefreshCw className="h-3.5 w-3.5" />
                                                    Renovar
                                                </button>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        )}

                        <section className="mt-12 border-t border-gray-200 pt-16">
                            {/* Value Proposition Header */}
                            <div className="mb-12 text-center">
                                <span className="inline-flex items-center gap-1.5 rounded-full gom-accent-bg-soft px-3 py-1 text-[10px] font-black uppercase tracking-widest adm-text border adm-border">
                                    Infraestructura Profesional
                                </span>
                                <h2 className="mt-4 text-3xl font-black tracking-tight text-gray-900 md:text-5xl">
                                    Más que Almacenamiento, <br/> una Herramienta de Negocios
                                </h2>
                                <p className="mt-5 text-base text-gray-600 max-w-3xl mx-auto leading-relaxed">
                                    No somos un simple servicio de archivos. GoPocket Video es una infraestructura especializada diseñada para creadores que monetizan. Tu contenido no solo se guarda, se prepara para el mercado.
                                </p>
                            </div>

                            <div className="grid gap-8 mb-16 sm:grid-cols-3 max-w-6xl mx-auto">
                                <div className="group bg-white p-7 rounded-3xl border border-gray-100 shadow-sm transition-all hover:shadow-md hover:border-gray-200">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 mb-5 group-hover:scale-110 transition-transform">
                                        <HardDrive className="h-6 w-6 text-blue-600" />
                                    </div>
                                    <h3 className="font-extrabold text-gray-900 text-lg">Cero Compresión</h3>
                                    <p className="text-sm text-gray-500 mt-2 leading-relaxed">A diferencia de los servicios de almacenamiento masivo, nosotros no destruimos la calidad de tus videos para ahorrar espacio. Tu arte se queda intacto, frame por frame.</p>
                                </div>
                                <div className="group bg-white p-7 rounded-3xl border border-gray-100 shadow-sm transition-all hover:shadow-md hover:border-gray-200">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 mb-5 group-hover:scale-110 transition-transform">
                                        <Zap className="h-6 w-6 text-emerald-600" />
                                    </div>
                                    <h3 className="font-extrabold text-gray-900 text-lg">Ecosistema Integrado</h3>
                                    <p className="text-sm text-gray-500 mt-2 leading-relaxed">Tu video está a un solo clic de convertirse en una Masterclass o un producto destacado en tu tienda. No es un archivo "muerto", es un activo listo para venderse.</p>
                                </div>
                                <div className="group bg-white p-7 rounded-3xl border border-gray-100 shadow-sm transition-all hover:shadow-md hover:border-gray-200">
                                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-fuchsia-50 mb-5 group-hover:scale-110 transition-transform">
                                        <ShieldCheck className="h-6 w-6 text-fuchsia-600" />
                                    </div>
                                    <h3 className="font-extrabold text-gray-900 text-lg">Grado Empresarial</h3>
                                    <p className="text-sm text-gray-500 mt-2 leading-relaxed">Usamos tecnología de baja latencia diseñada para streaming de alta velocidad. Tu público verá tus videos instantáneamente, sin esperas ni "buffering" infinito.</p>
                                </div>
                            </div>

                            {/* Deep Comparison Callout */}
                            <div className="mb-16 rounded-3xl bg-gray-900 p-8 text-white shadow-2xl md:p-12">
                                <div className="grid gap-10 md:grid-cols-2">
                                    <div>
                                        <h3 className="text-2xl font-black mb-4">¿Por qué infraestructura especializada?</h3>
                                        <p className="text-gray-400 text-sm leading-relaxed mb-6">
                                            Los servicios de almacenamiento masivo gratuito o "barato" están diseñados para documentos y fotos personales. No están hechos para manejar el flujo de datos de un creador de contenido profesional.
                                        </p>
                                        <div className="space-y-4">
                                            <div className="flex items-start gap-3">
                                                <div className="mt-1 h-5 w-5 shrink-0 rounded-full adm-tint-20 flex items-center justify-center">
                                                    <CheckCircle2 className="h-3 w-3 adm-text" />
                                                </div>
                                                <p className="text-sm"><strong className="text-white">Sin cuellos de botella:</strong> Entrega instantánea de video a tu audiencia en cualquier parte del mundo.</p>
                                            </div>
                                            <div className="flex items-start gap-3">
                                                <div className="mt-1 h-5 w-5 shrink-0 rounded-full adm-tint-20 flex items-center justify-center">
                                                    <CheckCircle2 className="h-3 w-3 adm-text" />
                                                </div>
                                                <p className="text-sm"><strong className="text-white">Fidelidad 1:1:</strong> No tocamos un solo pixel de tu video. Calidad original garantizada.</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="bg-white/5 rounded-2xl p-6 border border-white/10">
                                        <h4 className="text-xs font-black uppercase tracking-widest adm-text mb-4">Diferencia Técnica</h4>
                                        <div className="space-y-4">
                                            <div className="flex justify-between items-center text-xs pb-3 border-b border-white/10">
                                                <span className="text-gray-400">Compresión de Video</span>
                                                <span className="font-bold text-emerald-400">Nula (Preserva Arte)</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs pb-3 border-b border-white/10">
                                                <span className="text-gray-400">Velocidad de Carga</span>
                                                <span className="font-bold text-emerald-400">Ultra-Rápida R2 CDN</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs pb-3 border-b border-white/10">
                                                <span className="text-gray-400">Uso Comercial</span>
                                                <span className="font-bold text-emerald-400">Permitido e Integrado</span>
                                            </div>
                                            <div className="flex justify-between items-center text-xs">
                                                <span className="text-gray-400">Objetivo del Servicio</span>
                                                <span className="font-bold text-emerald-400">Monetización y Venta</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* ── CTA Banner: Contrata el plan a tu medida ── */}
                            <div className="my-10 mx-auto max-w-4xl rounded-3xl bg-gradient-to-r from-[var(--admin-p)] via-[var(--admin-p-hover)] to-violet-600 p-[2px] shadow-2xl shadow-[color:color-mix(in_srgb,var(--admin-p)_28%,transparent)]">
                                <div className="rounded-[22px] bg-white px-8 py-8 sm:px-12 sm:py-10 flex flex-col sm:flex-row items-center gap-6">
                                    <div className="flex-1 text-center sm:text-left">
                                        <span className="inline-block mb-2 text-[10px] font-black uppercase tracking-[0.2em] adm-text">Almacenamiento Profesional</span>
                                        <h3 className="text-2xl sm:text-3xl font-black text-gray-900 leading-tight">
                                            Contrata el plan<br className="hidden sm:block" /> <span className="adm-text">a tu medida</span>
                                        </h3>
                                        <p className="mt-3 text-sm text-gray-500 max-w-md leading-relaxed">
                                            Sin contratos anuales, sin letra chica. Paga solo el espacio que usas con tu PocketCash y amplía cuando lo necesites.
                                        </p>
                                    </div>
                                    <div className="shrink-0 flex flex-col gap-3 items-center">
                                        <a
                                            href="#planes"
                                            className="inline-flex items-center gap-2 rounded-2xl gom-accent-bg px-7 py-3.5 text-sm font-black text-white shadow-lg transition-all hover:scale-105 active:scale-100"
                                        >
                                            Ver planes
                                            <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M12 5l7 7-7 7"/></svg>
                                        </a>
                                        <span className="text-[10px] font-bold text-gray-400">Desde $99 MXN / mes</span>
                                    </div>
                                </div>
                            </div>

                            <div id="planes" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                                {plans.map((p) => {
                                    const rec = p.id === recommendedId;
                                    const isHighlighted = p.highlight || rec;
                                    
                                    return (
                                        <div
                                            key={p.id}
                                            className={`relative flex flex-col bg-white overflow-hidden transition-all duration-200 group rounded-xl ${
                                                isHighlighted
                                                    ? 'border-2 border-[color:var(--admin-p)] scale-[1.02] sm:scale-105 z-10 shadow-xl'
                                                    : 'border border-gray-200 hover:border-gray-400 hover:shadow-md'
                                            }`}
                                        >
                                            {isHighlighted && (
                                                <div className="gom-accent-bg py-1.5 text-center text-[10px] font-black tracking-widest text-white uppercase shadow-sm">
                                                    Mejor Valor
                                                </div>
                                            )}
                                            
                                            <div className="p-6 flex flex-col flex-1">
                                                <div className="flex justify-between items-start mb-3">
                                                    <h3 className={`text-2xl font-extrabold tracking-tight ${isHighlighted ? 'text-gray-900' : 'text-gray-800'}`}>
                                                        {p.tier_label}
                                                    </h3>
                                                    {isHighlighted && <Sparkles className="w-5 h-5 adm-text" />}
                                                </div>
                                                
                                                <p className="text-sm text-gray-500 font-medium leading-relaxed mb-6 flex-1">
                                                    {p.description}
                                                </p>
                                                
                                                <div className="mb-5 pt-4 border-t border-gray-100 flex items-center justify-between">
                                                    <span className={`text-xs font-bold px-2.5 py-1 rounded-md ${isHighlighted ? 'adm-bg-softer adm-text' : 'bg-emerald-50 text-emerald-700'}`}>
                                                        +{formatBytes(p.quota_bytes)} / mes
                                                    </span>
                                                </div>
                                                
                                                <button
                                                    type="button"
                                                    disabled={!!purchaseId}
                                                    onClick={() => void buyPlan(p.id)}
                                                    className={`w-full py-3 px-4 text-sm font-extrabold transition-all flex items-center justify-center gap-2 rounded-lg border ${
                                                        isHighlighted 
                                                            ? 'gom-accent-bg border-transparent text-white shadow-md disabled:bg-gray-400 disabled:cursor-not-allowed' 
                                                            : 'bg-white border-gray-300 text-gray-900 hover:bg-gray-50 focus:ring-2 focus:ring-gray-200 disabled:bg-gray-100 disabled:text-gray-400 disabled:cursor-not-allowed'
                                                    }`}
                                                >
                                                    {purchaseId === p.id ? (
                                                        <>
                                                            <Loader2 className="w-4 h-4 animate-spin" /> Procesando
                                                        </>
                                                    ) : (
                                                        <>Adquirir por {mxn.format(p.price_mxn)}</>
                                                    )}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </section>

                        <section>
                            <h2 className="mb-4 text-sm font-black uppercase tracking-widest text-gray-700">Biblioteca</h2>
                            {files.length === 0 ? (
                                <div className="rounded-2xl border border-dashed border-gray-300 bg-white px-6 py-16 text-center text-sm text-gray-600">
                                    Aún no hay vídeos. Sube el primero y publícalo en tu perfil con un clic.
                                </div>
                            ) : (
                                <ul className="space-y-3">
                                    {files.map((f) => {
                                        const isAud = isAudioMedia(f.content_type, f.public_url);
                                        return (
                                        <li
                                            key={f.id}
                                            className="flex flex-col gap-4 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm sm:flex-row sm:items-stretch sm:justify-between"
                                        >
                                            <div className="flex min-w-0 flex-1 flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                                                <div className="relative h-24 w-full shrink-0 overflow-hidden rounded-xl border border-gray-200 bg-gray-100 sm:h-20 sm:w-36">
                                                    {f.thumbnail_url ? (
                                                        <img
                                                            src={f.thumbnail_url}
                                                            alt=""
                                                            className="h-full w-full object-cover"
                                                        />
                                                    ) : isAud ? (
                                                        <div className="flex h-full w-full items-center justify-center bg-emerald-50">
                                                            <Music className="h-10 w-10 text-emerald-500" />
                                                        </div>
                                                    ) : (
                                                        <video
                                                            src={`${f.public_url}#t=0.5`}
                                                            className="h-full w-full object-cover"
                                                            preload="metadata"
                                                            muted
                                                            playsInline
                                                        />
                                                    )}
                                                </div>
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <p className="truncate font-bold text-gray-900">{f.title || 'Sin título'}</p>
                                                        <span
                                                            className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-black uppercase tracking-wide ${
                                                                f.visibility === 'private'
                                                                    ? 'bg-gray-200 text-gray-700'
                                                                    : f.visibility === 'subscribers'
                                                                      ? 'bg-blue-100 text-blue-800'
                                                                      : 'bg-emerald-100 text-emerald-800'
                                                            }`}
                                                        >
                                                            {f.visibility === 'private'
                                                                ? 'Privado'
                                                                : f.visibility === 'subscribers'
                                                                  ? 'Suscriptores'
                                                                  : 'Público'}
                                                        </span>
                                                    </div>
                                                    {f.description ? (
                                                        <p className="mt-0.5 line-clamp-2 text-xs text-gray-500">{f.description}</p>
                                                    ) : null}
                                                    <p className="mt-1 text-xs text-gray-600">
                                                        {formatBytes(f.bytes)} · {new Date(f.created_at).toLocaleString('es-MX')}
                                                    </p>
                                                    <p className="mt-1 truncate font-mono text-[10px] text-gray-500">{f.public_url}</p>
                                                </div>
                                            </div>
                                            <div className="flex shrink-0 flex-wrap gap-2">
                                                <button
                                                    type="button"
                                                    title={
                                                        f.visibility === 'public'
                                                            ? 'Copiar enlace para compartir (redes)'
                                                            : 'Copiar URL del archivo'
                                                    }
                                                    onClick={() => {
                                                        const share =
                                                            f.visibility === 'public' && typeof window !== 'undefined'
                                                                ? `${window.location.origin}/v/${encodeURIComponent(f.id)}`
                                                                : f.public_url;
                                                        void navigator.clipboard.writeText(share);
                                                    }}
                                                    className="rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-800 hover:bg-gray-50"
                                                >
                                                    <Copy className="mx-auto h-4 w-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPublishFile(f);
                                                        setPublishBody(f.title || '');
                                                        const v = f.visibility;
                                                        setPublishVisibility(
                                                            v === 'subscribers' || v === 'private' ? v : 'public',
                                                        );
                                                    }}
                                                    className="rounded-xl border border-violet-300 bg-violet-600 px-4 py-2 text-xs font-black text-white hover:bg-violet-700"
                                                >
                                                    Publicar
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => void removeFile(f.id)}
                                                    className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700 hover:bg-red-100"
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </button>
                                            </div>
                                        </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </section>
                    </div>
                )}
            </div>

            {publishFile && (
                <div className="fixed inset-0 z-[200] flex items-end justify-center bg-black/40 p-4 backdrop-blur-sm sm:items-center">
                    <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-xl">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <p className="text-[10px] font-black uppercase tracking-widest text-violet-700">Publicar en el muro</p>
                                <p className="mt-1 font-bold text-gray-900">Como cualquier vídeo del feed</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => !publishBusy && setPublishFile(null)}
                                className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>
                        <p className="mt-2 truncate text-xs text-gray-500">{publishFile.public_url}</p>
                        {/* Visibilidad */}
                        <p className="mt-4 mb-2 text-xs font-bold text-gray-700">Visibilidad</p>
                        <div className="grid grid-cols-3 gap-2 mb-4">
                            {([
                                { id: 'public' as const, Icon: Globe, label: 'Público', desc: 'Todos', color: 'adm-text', bg: 'gom-accent-bg-soft', ring: 'ring-[color:var(--admin-p)] border-[color:var(--admin-p)]' },
                                { id: 'subscribers' as const, Icon: Users, label: 'Suscriptores', desc: 'Solo seguidores', color: 'text-blue-600', bg: 'bg-blue-50', ring: 'ring-blue-500 border-blue-500' },
                                { id: 'private' as const, Icon: Lock, label: 'Privado', desc: 'Solo tú', color: 'text-gray-600', bg: 'bg-gray-100', ring: 'ring-gray-500 border-gray-500' },
                            ] as const).map(({ id, Icon, label, desc, color, bg, ring }) => (
                                <button
                                    key={id}
                                    type="button"
                                    disabled={publishBusy}
                                    onClick={() => setPublishVisibility(id)}
                                    className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-center transition-all disabled:opacity-50 ${
                                        publishVisibility === id
                                            ? `${ring} ${bg} shadow-sm`
                                            : 'border-gray-200 bg-white hover:border-gray-300'
                                    }`}
                                >
                                    <div className={`flex h-8 w-8 items-center justify-center rounded-full ${publishVisibility === id ? bg : 'bg-gray-100'}`}>
                                        <Icon className={`h-4 w-4 ${publishVisibility === id ? color : 'text-gray-400'}`} />
                                    </div>
                                    <span className={`text-[11px] font-black ${publishVisibility === id ? color : 'text-gray-600'}`}>{label}</span>
                                    <span className="text-[9px] text-gray-400">{desc}</span>
                                </button>
                            ))}
                        </div>
                        <label className="mt-4 block text-xs font-bold text-gray-700">Texto del post (opcional)</label>
                        <textarea
                            value={publishBody}
                            onChange={(e) => setPublishBody(e.target.value)}
                            rows={3}
                            disabled={publishBusy}
                            placeholder="¿Qué quieres decir junto al vídeo?"
                            className="mt-1 w-full resize-none rounded-xl border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 placeholder-gray-400 focus:border-violet-500 focus:outline-none focus:ring-2 focus:ring-violet-200"
                        />
                        <div className="mt-5 flex gap-3">
                            <button
                                type="button"
                                disabled={publishBusy}
                                onClick={() => setPublishFile(null)}
                                className="flex-1 rounded-xl border border-gray-300 bg-white py-2.5 text-sm font-bold text-gray-700 hover:bg-gray-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                disabled={publishBusy}
                                onClick={() => void submitPublish()}
                                className="flex-1 rounded-xl bg-violet-600 py-2.5 text-sm font-black text-white hover:bg-violet-700 disabled:opacity-50"
                            >
                                {publishBusy ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : 'Publicar ahora'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
