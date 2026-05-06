'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Search, Loader2, User, Building2, Users, Radio, X } from 'lucide-react';

export type GlobalSearchHit = {
    kind: 'person' | 'business' | 'community' | 'channel';
    id: string;
    title: string;
    subtitle: string | null;
    avatar_url: string | null;
    href: string;
};

type Payload = {
    people: GlobalSearchHit[];
    businesses: GlobalSearchHit[];
    communities: GlobalSearchHit[];
    channels: GlobalSearchHit[];
};

const SECTIONS: { key: keyof Payload; label: string; icon: typeof User }[] = [
    { key: 'people', label: 'Personas', icon: User },
    { key: 'businesses', label: 'Empresas', icon: Building2 },
    { key: 'communities', label: 'Comunidades', icon: Users },
    { key: 'channels', label: 'Canales', icon: Radio },
];

function HitRow({ hit, onNavigate }: { hit: GlobalSearchHit; onNavigate: () => void }) {
    const Icon =
        hit.kind === 'person'
            ? User
            : hit.kind === 'business'
              ? Building2
              : hit.kind === 'community'
                ? Users
                : Radio;
    return (
        <Link
            href={hit.href}
            onClick={onNavigate}
            className="flex items-center gap-3 px-3 py-2.5 hover:bg-gray-50 active:bg-gray-100 transition-colors min-h-[48px] touch-manipulation"
        >
            <div className="h-10 w-10 shrink-0 rounded-full bg-gray-100 overflow-hidden flex items-center justify-center ring-1 ring-gray-100">
                {hit.avatar_url ? (
                    <img src={hit.avatar_url} alt="" className="h-full w-full object-cover" />
                ) : (
                    <Icon className="h-4 w-4 text-gray-400" />
                )}
            </div>
            <div className="min-w-0 flex-1 text-left">
                <p className="text-sm font-semibold text-gray-900 truncate">{hit.title}</p>
                {hit.subtitle ? <p className="text-[11px] text-gray-500 truncate">{hit.subtitle}</p> : null}
            </div>
        </Link>
    );
}

export function HomeGlobalSearchField({
    className = '',
    inputClassName = '',
}: {
    className?: string;
    inputClassName?: string;
}) {
    const [q, setQ] = useState('');
    const [open, setOpen] = useState(false);
    const [loading, setLoading] = useState(false);
    const [data, setData] = useState<Payload | null>(null);
    const wrapRef = useRef<HTMLDivElement>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        const t = q.trim();
        if (t.length < 2) {
            setData(null);
            setLoading(false);
            return;
        }
        setLoading(true);
        debounceRef.current = setTimeout(() => {
            void (async () => {
                try {
                    const res = await fetch(`/api/search/global?q=${encodeURIComponent(t)}`, { cache: 'no-store' });
                    const j = (await res.json()) as Payload & { error?: string };
                    if (!res.ok) {
                        setData({ people: [], businesses: [], communities: [], channels: [] });
                        return;
                    }
                    setData({
                        people: j.people || [],
                        businesses: j.businesses || [],
                        communities: j.communities || [],
                        channels: j.channels || [],
                    });
                } catch {
                    setData(null);
                } finally {
                    setLoading(false);
                }
            })();
        }, 300);
        return () => {
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
    }, [q]);

    useEffect(() => {
        const onDoc = (e: MouseEvent | TouchEvent) => {
            const el = wrapRef.current;
            if (!el) return;
            if (!el.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', onDoc);
        document.addEventListener('touchstart', onDoc, { passive: true });
        return () => {
            document.removeEventListener('mousedown', onDoc);
            document.removeEventListener('touchstart', onDoc);
        };
    }, []);

    const totalHits =
        (data?.people.length || 0) +
        (data?.businesses.length || 0) +
        (data?.communities.length || 0) +
        (data?.channels.length || 0);

    const showPanel = open && q.trim().length >= 2 && (loading || data !== null);

    const panelClass =
        'absolute left-0 right-0 z-[80] mt-1 max-h-[min(70vh,24rem)] overflow-y-auto rounded-2xl border border-gray-200 bg-white shadow-xl overscroll-contain';

    return (
        <div ref={wrapRef} className={`relative ${className}`}>
            <div className="relative flex items-center">
                <input
                    type="search"
                    enterKeyHint="search"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    value={q}
                    onChange={(e) => {
                        setQ(e.target.value);
                        setOpen(true);
                    }}
                    onFocus={() => {
                        if (q.trim().length >= 2) setOpen(true);
                    }}
                    placeholder="Nombre, @nick, empresa, comunidad o canal…"
                    className={`w-full rounded-full border border-gray-300 bg-gray-100 py-2.5 pl-4 pr-20 text-sm text-gray-900 placeholder-gray-500 focus:border-red-500 focus:outline-none focus:ring-1 focus:ring-red-500 ${inputClassName}`}
                />
                <Search className="pointer-events-none absolute right-10 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                {q ? (
                    <button
                        type="button"
                        aria-label="Limpiar búsqueda"
                        className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-600 touch-manipulation"
                        onClick={() => {
                            setQ('');
                            setData(null);
                            setOpen(false);
                        }}
                    >
                        <X className="h-4 w-4" />
                    </button>
                ) : null}
            </div>

            {showPanel ? (
                <div className={panelClass} role="listbox">
                    {loading && !data ? (
                        <div className="flex items-center justify-center gap-2 py-8 text-sm text-gray-500">
                            <Loader2 className="h-5 w-5 animate-spin text-red-500" />
                            Buscando…
                        </div>
                    ) : data && totalHits === 0 && !loading ? (
                        <p className="px-4 py-6 text-center text-sm text-gray-500">Sin resultados para “{q.trim()}”.</p>
                    ) : data && totalHits > 0 ? (
                        <div className={`py-1 ${loading ? 'opacity-70 pointer-events-none' : ''}`}>
                            {loading ? (
                                <div className="flex items-center justify-center gap-2 py-1 text-xs text-gray-500 border-b border-gray-100">
                                    <Loader2 className="h-3.5 w-3.5 animate-spin text-red-500" />
                                    Actualizando…
                                </div>
                            ) : null}
                            {SECTIONS.map(({ key, label, icon: SecIcon }) => {
                                const rows = data[key] || [];
                                if (rows.length === 0) return null;
                                return (
                                    <div key={key} className="border-b border-gray-100 last:border-0">
                                        <div className="flex items-center gap-2 px-3 py-2 text-[10px] font-extrabold uppercase tracking-wider text-gray-400">
                                            <SecIcon className="h-3.5 w-3.5" />
                                            {label}
                                        </div>
                                        {rows.map((hit) => (
                                            <HitRow key={`${hit.kind}-${hit.id}`} hit={hit} onNavigate={() => setOpen(false)} />
                                        ))}
                                    </div>
                                );
                            })}
                        </div>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}
