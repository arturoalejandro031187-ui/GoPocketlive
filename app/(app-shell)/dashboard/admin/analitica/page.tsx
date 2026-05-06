'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { BarChart3, ChevronLeft, ChevronRight, Download, Loader2, RefreshCcw } from 'lucide-react';

type CountRow = { key: string; count: number };
type PostTopDetail = {
    post_id: string;
    views: number;
    title: string;
    thumbnail_url: string | null;
    author_label: string;
    public_url: string | null;
};
type AnalyticsPayload = {
    ok?: boolean;
    /** true si el servidor calculó sin la RPC (función no migrada en Supabase) */
    analytics_fallback?: boolean;
    warning?: string;
    range_days: number;
    since: string;
    totals: {
        page_views: number;
        post_views: number;
        unique_visitors: number;
        unique_guest_visitors: number;
        unique_sessions: number;
        unique_post_visitors: number;
        guest_page_views: number;
    };
    top_pages: CountRow[];
    top_guest_pages: CountRow[];
    top_posts: CountRow[];
    top_posts_detail?: PostTopDetail[];
    traffic_sources: CountRow[];
    social_sources: CountRow[];
    error?: string;
};

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

/** Texto para tarjetas/listas: cifra completa con separadores; desde 1M también notación compacta en tooltip. */
function formatCountDisplay(n: number): { text: string; title?: string } {
    if (!Number.isFinite(n) || n < 0) return { text: '0' };
    const full = n.toLocaleString('es-MX', { maximumFractionDigits: 0 });
    if (n >= 1_000_000) {
        const compact = new Intl.NumberFormat('es-MX', {
            notation: 'compact',
            compactDisplay: 'short',
            maximumFractionDigits: 2,
        }).format(n);
        return { text: compact, title: full };
    }
    return { text: full };
}

function friendlyPageLabel(path: string) {
    const p = String(path || '').trim();
    if (!p || p === '/') return 'Inicio (portada principal)';
    if (p === '/dashboard/admin/analitica') return 'Panel Admin > Analítica';
    if (/^\/dashboard\/admin(\/|$)/.test(p)) return 'Panel de administración';
    if (/^\/dashboard(\/|$)/.test(p)) return 'Panel de usuario';
    if (/^\/negocio\/[^/]+$/i.test(p)) return 'Perfil de negocio';
    if (/^\/perfil\/[^/]+\/p\/[^/]+$/i.test(p)) return 'Post compartido (perfil)';
    if (/^\/perfil\/[^/]+$/i.test(p)) return 'Perfil de usuario';
    if (/^\/live\/[^/]+$/i.test(p)) return 'Sala en vivo';
    if (/^\/v\/[^/]+$/i.test(p)) return 'Video público';
    return `Página: ${p}`;
}

function MetricCard({ label, value }: { label: string; value: number }) {
    const { text, title } = formatCountDisplay(value);
    return (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm min-w-0">
            <p className="text-[11px] uppercase tracking-wide font-extrabold text-gray-500">{label}</p>
            <p
                className="text-xl sm:text-2xl font-black text-gray-900 mt-1 tabular-nums min-w-0 break-words leading-tight"
                title={title ?? undefined}
            >
                {text}
            </p>
        </div>
    );
}

function csvEscape(v: unknown) {
    const s = v === null || v === undefined ? '' : String(v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
}

function rowsToCsv(headers: string[], rows: Array<Record<string, unknown>>) {
    const lines = [headers.map(csvEscape).join(',')];
    for (const r of rows) {
        lines.push(headers.map((h) => csvEscape((r as any)[h])).join(','));
    }
    return lines.join('\r\n');
}

function buildAnalyticsCsv(d: AnalyticsPayload) {
    const blocks: string[] = [];
    blocks.push('SECCIÓN,resumen');
    blocks.push(`Rango (días),${d.range_days}`);
    blocks.push(`Desde (UTC),${d.since}`);
    blocks.push('');
    blocks.push(rowsToCsv(['metric', 'value'], [
        { metric: 'page_views', value: d.totals.page_views },
        { metric: 'post_views', value: d.totals.post_views },
        { metric: 'unique_visitors', value: d.totals.unique_visitors },
        { metric: 'unique_guest_visitors', value: d.totals.unique_guest_visitors },
        { metric: 'unique_sessions', value: d.totals.unique_sessions },
        { metric: 'guest_page_views', value: d.totals.guest_page_views },
        { metric: 'unique_post_visitors', value: d.totals.unique_post_visitors },
    ]));
    blocks.push('');
    blocks.push('SECCIÓN,top_pages');
    blocks.push(rowsToCsv(['path', 'views'], (d.top_pages || []).map((r) => ({ path: r.key, views: r.count }))));
    blocks.push('');
    blocks.push('SECCIÓN,top_guest_pages');
    blocks.push(rowsToCsv(['path', 'views'], (d.top_guest_pages || []).map((r) => ({ path: r.key, views: r.count }))));
    blocks.push('');
    blocks.push('SECCIÓN,top_posts');
    const detail = d.top_posts_detail?.length ? d.top_posts_detail : null;
    if (detail) {
        blocks.push(
            rowsToCsv(['post_id', 'views', 'title', 'author', 'thumbnail_url', 'public_url'], detail.map((p) => ({
                post_id: p.post_id,
                views: p.views,
                title: p.title,
                author: p.author_label,
                thumbnail_url: p.thumbnail_url || '',
                public_url: p.public_url || '',
            })))
        );
    } else {
        blocks.push(rowsToCsv(['post_id', 'views'], (d.top_posts || []).map((r) => ({ post_id: r.key, views: r.count }))));
    }
    blocks.push('');
    blocks.push('SECCIÓN,traffic_sources');
    blocks.push(rowsToCsv(['source', 'count'], (d.traffic_sources || []).map((r) => ({ source: r.key, count: r.count }))));
    blocks.push('');
    blocks.push('SECCIÓN,social_sources');
    blocks.push(rowsToCsv(['network', 'count'], (d.social_sources || []).map((r) => ({ network: r.key, count: r.count }))));
    return blocks.join('\r\n');
}

function triggerDownload(filename: string, text: string) {
    const blob = new Blob([`\ufeff${text}`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
}

function PaginatedCountList({
    title,
    rows,
    pageSize = 6,
    valueLabel = 'Veces',
    keyFormatter,
}: {
    title: string;
    rows: CountRow[];
    pageSize?: number;
    valueLabel?: string;
    keyFormatter?: (key: string) => string;
}) {
    const [page, setPage] = useState(0);
    const totalPages = Math.max(1, Math.ceil((rows.length || 1) / pageSize));

    useEffect(() => {
        setPage(0);
    }, [rows]);

    const safePage = Math.min(page, totalPages - 1);
    const slice = useMemo(() => {
        const p = Math.max(0, safePage);
        return rows.slice(p * pageSize, p * pageSize + pageSize);
    }, [rows, pageSize, safePage]);

    return (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="text-sm font-bold text-gray-900">{title}</h3>
                {rows.length > pageSize ? (
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                            disabled={safePage <= 0}
                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                            aria-label="Anterior"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-gray-600 tabular-nums px-1">
                            {safePage + 1}/{totalPages}
                        </span>
                        <button
                            type="button"
                            className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                            disabled={safePage >= totalPages - 1}
                            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                            aria-label="Siguiente"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                ) : null}
            </div>

            {rows.length === 0 ? (
                <p className="text-xs text-gray-500">Sin datos aún.</p>
            ) : (
                <ul className="space-y-2">
                    {slice.map((r) => {
                        const cv = formatCountDisplay(r.count);
                        return (
                            <li key={`${r.key}-${r.count}`} className="flex items-start justify-between gap-3 text-xs">
                                <div className="min-w-0">
                                    <span className="text-gray-800 font-semibold break-words">{keyFormatter ? keyFormatter(r.key) : r.key}</span>
                                    {keyFormatter ? <p className="text-[10px] text-gray-500 break-all mt-0.5">{r.key}</p> : null}
                                </div>
                                <span className="shrink-0 text-right max-w-[45%]">
                                    <span className="font-black text-gray-900 tabular-nums break-all" title={cv.title}>
                                        {cv.text}
                                    </span>
                                    <span className="block text-[10px] text-gray-500 font-semibold">{valueLabel}</span>
                                </span>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

function PaginatedPostTopList({ title, detail, fallback }: { title: string; detail?: PostTopDetail[]; fallback: CountRow[] }) {
    const rows: PostTopDetail[] =
        detail && detail.length
            ? detail
            : fallback.map((r) => ({
                  post_id: r.key,
                  views: r.count,
                  title: 'Publicación (sin metadatos cargados)',
                  thumbnail_url: null,
                  author_label: '—',
                  public_url: null,
              }));

    const [page, setPage] = useState(0);
    const pageSize = 4;
    const totalPages = Math.max(1, Math.ceil((rows.length || 1) / pageSize));

    useEffect(() => {
        setPage(0);
    }, [detail, fallback]);

    const safePage = Math.min(page, totalPages - 1);
    const slice = useMemo(() => {
        const p = Math.max(0, safePage);
        return rows.slice(p * pageSize, p * pageSize + pageSize);
    }, [rows, safePage]);

    return (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
            <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                    <h3 className="text-sm font-bold text-gray-900">{title}</h3>
                    <p className="text-[11px] text-gray-500 mt-1">Miniatura + texto (no solo el ID).</p>
                </div>
                {rows.length > pageSize ? (
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                            disabled={safePage <= 0}
                            onClick={() => setPage((p) => Math.max(0, p - 1))}
                            aria-label="Anterior"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-[11px] text-gray-600 tabular-nums px-1">
                            {safePage + 1}/{totalPages}
                        </span>
                        <button
                            type="button"
                            className="p-1 rounded-lg border border-gray-200 hover:bg-gray-50 disabled:opacity-40"
                            disabled={safePage >= totalPages - 1}
                            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                            aria-label="Siguiente"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    </div>
                ) : null}
            </div>

            {rows.length === 0 ? (
                <p className="text-xs text-gray-500">Sin datos aún.</p>
            ) : (
                <ul className="space-y-3">
                    {slice.map((p) => {
                        const id = p.post_id;
                        const views = p.views;
                        const viewsFmt = formatCountDisplay(views);
                        const titleText = p.title;
                        const thumb = p.thumbnail_url;
                        const author = p.author_label;
                        const url = p.public_url;
                        return (
                            <li key={id} className="flex gap-3">
                                <div className="w-14 h-14 rounded-xl bg-gray-100 border border-gray-200 overflow-hidden shrink-0">
                                    {thumb ? (
                                        <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-[10px] text-gray-500 font-bold px-1 text-center">
                                            Sin foto
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-xs font-bold text-gray-900 line-clamp-2">{titleText}</p>
                                    <p className="text-[11px] text-gray-600 mt-0.5 line-clamp-1">
                                        <span className="font-semibold text-gray-700">Autor:</span> {author || '—'}
                                    </p>
                                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                                        <p className="text-[11px] font-black adm-text tabular-nums min-w-0" title={viewsFmt.title}>
                                            {viewsFmt.text} vistas
                                        </p>
                                        {url ? (
                                            <a
                                                href={url}
                                                target="_blank"
                                                rel="noreferrer"
                                                className="text-[11px] font-bold text-gray-900 underline underline-offset-2"
                                            >
                                                Abrir publicación
                                            </a>
                                        ) : (
                                            <span className="text-[11px] text-gray-500 break-all">ID: {id}</span>
                                        )}
                                    </div>
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}

export default function AdminAnaliticaPage() {
    const [token, setToken] = useState<string | null>(null);
    const [allowed, setAllowed] = useState<boolean | null>(null);
    const [days, setDays] = useState(7);
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState<AnalyticsPayload | null>(null);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
        const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => setToken(s?.access_token ?? null));
        return () => sub.subscription.unsubscribe();
    }, []);

    const checkAdmin = useCallback(async () => {
        if (!token) {
            setAllowed(false);
            return;
        }
        const r = await fetchWithTimeout('/api/admin/ping', { headers: { Authorization: `Bearer ${token}` } });
        setAllowed(r.ok);
    }, [token]);

    const load = useCallback(async () => {
        if (!token || !allowed) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const r = await fetchWithTimeout(`/api/admin/analytics/overview?days=${days}`, {
                headers: { Authorization: `Bearer ${token}` },
                cache: 'no-store',
            });
            const j = (await r.json().catch(() => ({}))) as AnalyticsPayload;
            if (!r.ok) {
                setError(j.error || 'No se pudo cargar analítica');
                setData(null);
            } else {
                setData(j);
            }
        } catch {
            setError('Error de red al cargar analítica');
            setData(null);
        } finally {
            setLoading(false);
        }
    }, [token, allowed, days]);

    useEffect(() => {
        void checkAdmin();
    }, [checkAdmin]);

    useEffect(() => {
        if (allowed) void load();
        else if (allowed === false) setLoading(false);
    }, [allowed, load]);

    const totals = useMemo(
        () =>
            data?.totals || {
                page_views: 0,
                post_views: 0,
                unique_visitors: 0,
                unique_guest_visitors: 0,
                unique_sessions: 0,
                unique_post_visitors: 0,
                guest_page_views: 0,
            },
        [data]
    );

    const download = useCallback(() => {
        if (!data) return;
        const stamp = new Date().toISOString().slice(0, 10);
        triggerDownload(`gopocket-analitica-${data.range_days}d-${stamp}.csv`, buildAnalyticsCsv(data));
    }, [data]);

    if (!token) return <div className="p-6 text-center text-gray-600">Inicia sesión para ver analítica.</div>;

    if (allowed === false) {
        return (
            <div className="p-6 max-w-lg mx-auto rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 text-sm">
                No tienes permisos de administrador para ver analítica.
            </div>
        );
    }

    return (
        <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-black text-gray-900 flex items-center gap-2">
                        <BarChart3 className="w-8 h-8 adm-icon" />
                        Analítica de tráfico y contenido
                    </h1>
                    <p className="text-sm text-gray-600 mt-1">
                        Entradas a GoPocket Live, páginas visitadas, origen (Facebook/Threads/X/Instagram) y vistas a posts.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <select
                        value={days}
                        onChange={(e) => setDays(Number(e.target.value))}
                        className="rounded-xl border border-gray-200 px-3 py-2 text-sm bg-white"
                    >
                        <option value={1}>Último día</option>
                        <option value={7}>Últimos 7 días</option>
                        <option value={30}>Últimos 30 días</option>
                    </select>
                    <button
                        type="button"
                        onClick={download}
                        disabled={!data || loading}
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm font-bold text-gray-900 hover:bg-gray-50 disabled:opacity-40"
                    >
                        <Download className="w-4 h-4" />
                        Descargar CSV
                    </button>
                    <button
                        type="button"
                        onClick={() => void load()}
                        className="inline-flex items-center gap-2 rounded-xl bg-gray-900 px-3 py-2 text-sm font-bold text-white hover:bg-gray-800"
                    >
                        <RefreshCcw className="w-4 h-4" />
                        Actualizar
                    </button>
                </div>
            </div>

            {loading ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="w-9 h-9 animate-spin adm-icon" />
                </div>
            ) : (
                <>
                    {error ? (
                        <div className="rounded-2xl border border-red-200 bg-red-50 text-red-800 px-4 py-3 text-sm">{error}</div>
                    ) : null}

                    {!error && data?.warning ? (
                        <div className="rounded-2xl border border-amber-200 bg-amber-50 text-amber-950 px-4 py-3 text-sm leading-relaxed">
                            <span className="font-bold">Nota: </span>
                            {data.warning}
                        </div>
                    ) : null}

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <MetricCard label="Vistas de páginas" value={totals.page_views} />
                        <MetricCard label="Vistas de posts" value={totals.post_views} />
                        <MetricCard label="Visitantes únicos" value={totals.unique_visitors} />
                        <MetricCard label="Visitantes sin registro" value={totals.unique_guest_visitors} />
                        <MetricCard label="Sesiones únicas" value={totals.unique_sessions} />
                        <MetricCard label="Vistas de páginas sin registro" value={totals.guest_page_views} />
                        <MetricCard label="Visitantes únicos en posts" value={totals.unique_post_visitors} />
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-4">
                        <PaginatedCountList
                            title="Páginas más visitadas (claro)"
                            rows={data?.top_pages || []}
                            keyFormatter={friendlyPageLabel}
                        />
                        <PaginatedCountList
                            title="Páginas más vistas sin registro (claro)"
                            rows={data?.top_guest_pages || []}
                            keyFormatter={friendlyPageLabel}
                        />
                        <PaginatedPostTopList
                            title="Posts más vistos"
                            detail={data?.top_posts_detail}
                            fallback={data?.top_posts || []}
                        />
                        <PaginatedCountList title="Tipo de entrada (direct/utm/referrer)" rows={data?.traffic_sources || []} />
                        <PaginatedCountList title="Origen social" rows={data?.social_sources || []} />
                    </div>
                </>
            )}
        </div>
    );
}
