'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '@/lib/supabase/client';
import { UserCog, Loader2, Search, Save, ChevronDown, ChevronRight } from 'lucide-react';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import { ADMIN_PLATFORM_NAV, type PlatformAdminNavGate } from '@/components/admin/adminNavConfig';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';

type GrantRow = {
    user_id: string;
    nickname: string | null;
    full_name: string | null;
    email: string | null;
    menu_keys: string[];
};

export default function AdminEquipoPage() {
    const [userId, setUserId] = useState<string | null>(null);
    const { loading: accessLoading, gate, showAdminBlock } = usePlatformAdminMenuAccess(userId);

    useEffect(() => {
        void (async () => {
            const { data } = await supabase.auth.getUser();
            setUserId(data.user?.id ?? null);
        })();
    }, []);

    const [forbidden, setForbidden] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [grants, setGrants] = useState<GrantRow[]>([]);
    const [allowedKeys, setAllowedKeys] = useState<string[]>([]);
    const [searchQ, setSearchQ] = useState('');
    const [searching, setSearching] = useState(false);
    const [suggestions, setSuggestions] = useState<{ id: string; nickname: string | null; full_name: string | null }[]>([]);
    const [expanded, setExpanded] = useState<Record<string, boolean>>({});
    const [draftKeysByUser, setDraftKeysByUser] = useState<Record<string, string[]>>({});

    const navGateForMenu: PlatformAdminNavGate | null | undefined = useMemo(() => {
        if (accessLoading && Boolean(gate?.hasFullPlatformAdmin)) return undefined;
        return gate ?? null;
    }, [accessLoading, gate]);

    const loadGrants = useCallback(async () => {
        const { data: sess } = await supabase.auth.getSession();
        const tok = sess.session?.access_token;
        if (!tok) {
            setForbidden(true);
            setLoading(false);
            return;
        }
        const r = await fetch('/api/admin/staff-permissions', { headers: { authorization: `Bearer ${tok}` } });
        if (r.status === 403) {
            setForbidden(true);
            setLoading(false);
            return;
        }
        if (!r.ok) {
            setLoading(false);
            return;
        }
        const j = (await r.json()) as { grants: GrantRow[]; allowedMenuKeys: string[] };
        setGrants(j.grants || []);
        setAllowedKeys(Array.isArray(j.allowedMenuKeys) ? j.allowedMenuKeys : []);
        const drafts: Record<string, string[]> = {};
        for (const g of j.grants || []) {
            drafts[g.user_id] = [...(g.menu_keys || [])];
        }
        setDraftKeysByUser(drafts);
        setLoading(false);
    }, []);

    useEffect(() => {
        if (!userId || accessLoading) return;
        if (!gate?.canManageStaff) {
            setForbidden(true);
            setLoading(false);
            return;
        }
        void loadGrants();
    }, [userId, accessLoading, gate?.canManageStaff, loadGrants]);

    const runSearch = useCallback(async () => {
        const q = searchQ.trim();
        if (q.length < 2) {
            setSuggestions([]);
            return;
        }
        const { data: sess } = await supabase.auth.getSession();
        const tok = sess.session?.access_token;
        if (!tok) return;
        setSearching(true);
        try {
            const r = await fetch(`/api/admin/staff-profile-search?q=${encodeURIComponent(q)}`, {
                headers: { authorization: `Bearer ${tok}` },
            });
            if (r.ok) {
                const j = (await r.json()) as { users: { id: string; nickname: string | null; full_name: string | null }[] };
                setSuggestions(j.users || []);
            } else {
                setSuggestions([]);
            }
        } finally {
            setSearching(false);
        }
    }, [searchQ]);

    const toggleKey = (uid: string, key: string, on: boolean) => {
        setDraftKeysByUser((prev) => {
            const cur = new Set(prev[uid] || []);
            if (on) cur.add(key);
            else cur.delete(key);
            return { ...prev, [uid]: [...cur] };
        });
    };

    const saveUser = async (uid: string) => {
        const { data: sess } = await supabase.auth.getSession();
        const tok = sess.session?.access_token;
        if (!tok) return;
        setSaving(true);
        try {
            const keys = draftKeysByUser[uid] || [];
            const r = await fetch('/api/admin/staff-permissions', {
                method: 'POST',
                headers: { authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({ user_id: uid, menu_keys: keys }),
            });
            if (!r.ok) return;
            await loadGrants();
        } finally {
            setSaving(false);
        }
    };

    const pickSuggestion = (row: { id: string; nickname: string | null; full_name: string | null }) => {
        setSearchQ('');
        setSuggestions([]);
        setExpanded((e) => ({ ...e, [row.id]: true }));
        setDraftKeysByUser((prev) => ({
            ...prev,
            [row.id]: prev[row.id] || [],
        }));
        setGrants((prev) => {
            if (prev.some((g) => g.user_id === row.id)) return prev;
            return [
                ...prev,
                {
                    user_id: row.id,
                    nickname: row.nickname,
                    full_name: row.full_name,
                    email: null,
                    menu_keys: [],
                },
            ];
        });
    };

    if (forbidden || (!accessLoading && gate && !gate.canManageStaff)) {
        return (
            <div className="p-6 max-w-lg">
                <h1 className="text-xl font-bold text-gray-900">Equipo y permisos</h1>
                <p className="text-sm text-gray-600 mt-2">No tienes permiso para gestionar el equipo.</p>
            </div>
        );
    }

    const assignableEntries = ADMIN_PLATFORM_NAV.filter(
        (e) => !e.requiresStaffManager && allowedKeys.includes(e.menuKey),
    );

    return (
        <div className="p-6 max-w-3xl space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <UserCog className="w-7 h-7 adm-icon" />
                    Equipo y permisos
                </h1>
                <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                    Elige un usuario y marca las secciones del panel a las que puede entrar. Los cambios se guardan por
                    usuario.
                </p>
            </div>

            {showAdminBlock ? <AdminCollapsibleMenu defaultOpen navGate={navGateForMenu} className="shadow-sm" buttonClassName="py-3 px-4" /> : null}

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm space-y-3">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">Añadir o buscar usuario</p>
                <div className="flex gap-2 flex-wrap">
                    <div className="relative flex-1 min-w-[200px]">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input
                            value={searchQ}
                            onChange={(e) => setSearchQ(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && void runSearch()}
                            placeholder="Nickname, nombre o UUID…"
                            className="w-full rounded-xl border border-gray-200 pl-10 pr-3 py-2 text-sm"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={() => void runSearch()}
                        disabled={searching || searchQ.trim().length < 2}
                        className="inline-flex items-center gap-2 rounded-xl adm-bg-solid px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    >
                        {searching ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        Buscar
                    </button>
                </div>
                {suggestions.length > 0 ? (
                    <ul className="border border-gray-100 rounded-xl divide-y divide-gray-50 max-h-48 overflow-y-auto">
                        {suggestions.map((s) => (
                            <li key={s.id}>
                                <button
                                    type="button"
                                    onClick={() => pickSuggestion(s)}
                                    className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50"
                                >
                                    <span className="font-medium text-gray-900">{s.nickname || s.full_name || s.id}</span>
                                    {s.full_name && s.nickname ? (
                                        <span className="text-gray-500 text-xs block">{s.full_name}</span>
                                    ) : null}
                                    <span className="text-[10px] text-gray-400 font-mono block truncate">{s.id}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : null}
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm space-y-2">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400">Empleados</p>
                {loading ? (
                    <div className="flex items-center gap-2 text-gray-500 text-sm py-6 justify-center">
                        <Loader2 className="w-5 h-5 animate-spin" />
                        Cargando…
                    </div>
                ) : grants.length === 0 ? (
                    <p className="text-sm text-gray-500 py-4">Aún no hay permisos asignados. Busca un usuario y marca sus secciones.</p>
                ) : (
                    <ul className="space-y-2">
                        {grants.map((g) => {
                            const open = expanded[g.user_id] ?? false;
                            const draft = draftKeysByUser[g.user_id] || g.menu_keys || [];
                            const label = g.nickname || g.full_name || g.user_id;
                            return (
                                <li key={g.user_id} className="border border-gray-100 rounded-xl overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setExpanded((e) => ({ ...e, [g.user_id]: !open }))}
                                        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 bg-gray-50 text-left"
                                    >
                                        <span className="font-semibold text-sm text-gray-900 truncate">{label}</span>
                                        {open ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
                                    </button>
                                    {open ? (
                                        <div className="p-3 space-y-3 border-t border-gray-100">
                                            <p className="text-[11px] text-gray-500 font-mono break-all">{g.user_id}</p>
                                            <div className="grid gap-2 sm:grid-cols-2">
                                                {assignableEntries.map((entry) => {
                                                    const on = draft.includes(entry.menuKey);
                                                    return (
                                                        <label
                                                            key={entry.menuKey}
                                                            className="flex items-start gap-2 rounded-lg border border-gray-100 p-2 cursor-pointer hover:bg-gray-50"
                                                        >
                                                            <input
                                                                type="checkbox"
                                                                checked={on}
                                                                onChange={(e) => toggleKey(g.user_id, entry.menuKey, e.target.checked)}
                                                                className="mt-1 rounded border-gray-300"
                                                            />
                                                            <span className="min-w-0">
                                                                <span className="block text-sm font-medium text-gray-800">{entry.label}</span>
                                                                <span className="block text-[11px] text-gray-500 leading-snug">{entry.description}</span>
                                                            </span>
                                                        </label>
                                                    );
                                                })}
                                            </div>
                                            <button
                                                type="button"
                                                disabled={saving}
                                                onClick={() => void saveUser(g.user_id)}
                                                className="inline-flex items-center gap-2 rounded-xl adm-bg-solid px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                                            >
                                                <Save className="w-4 h-4" />
                                                Guardar
                                            </button>
                                        </div>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

        </div>
    );
}
