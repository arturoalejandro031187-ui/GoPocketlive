'use client';

import { useEffect, useState } from 'react';
import { Palette, RotateCcw, Save } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import {
    DEFAULT_ADMIN_PRIMARY_HEX,
    normalizeHexOrDefault,
    parseHex,
    readStoredAdminPrimary,
    writeStoredAdminPrimary,
    clearStoredAdminPrimary,
} from '@/lib/admin/adminThemePalette';
import { notifyAdminThemeChanged } from '@/components/admin/AdminThemeBridge';

export default function AdminAparienciaPage() {
    const [hex, setHex] = useState(DEFAULT_ADMIN_PRIMARY_HEX);
    const [saved, setSaved] = useState(false);
    const [token, setToken] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            try {
                const { data } = await supabase.auth.getSession();
                const accessToken = data.session?.access_token ?? null;
                if (!mounted) return;
                setToken(accessToken);

                const fallback = readStoredAdminPrimary();
                if (!accessToken) {
                    setHex(fallback);
                    return;
                }
                const res = await fetch('/api/admin/theme', {
                    headers: { authorization: `Bearer ${accessToken}` },
                    cache: 'no-store',
                });
                const j = await res.json().catch(() => ({}));
                const serverHex = normalizeHexOrDefault(j?.hex);
                setHex(serverHex);
                writeStoredAdminPrimary(serverHex);
                notifyAdminThemeChanged();
            } finally {
                if (mounted) setLoading(false);
            }
        };
        void load();
        return () => {
            mounted = false;
        };
    }, []);

    const valid = parseHex(hex) !== null;

    const guardar = () => {
        if (!valid || !token) return;
        const run = async () => {
            const next = normalizeHexOrDefault(hex);
            const res = await fetch('/api/admin/theme', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ hex: next }),
            });
            if (!res.ok) throw new Error('No se pudo guardar el tema global');
            writeStoredAdminPrimary(next);
            setHex(next);
            notifyAdminThemeChanged();
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
        };
        void run().catch((e) => {
            alert(e instanceof Error ? e.message : 'No se pudo guardar');
        });
    };

    const restablecer = () => {
        if (!token) return;
        const run = async () => {
            const res = await fetch('/api/admin/theme', {
                method: 'PUT',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ hex: DEFAULT_ADMIN_PRIMARY_HEX }),
            });
            if (!res.ok) throw new Error('No se pudo restablecer el tema global');
            clearStoredAdminPrimary();
            setHex(DEFAULT_ADMIN_PRIMARY_HEX);
            notifyAdminThemeChanged();
            setSaved(true);
            window.setTimeout(() => setSaved(false), 2000);
        };
        void run().catch((e) => {
            alert(e instanceof Error ? e.message : 'No se pudo restablecer');
        });
    };

    return (
        <div className="p-6 max-w-lg space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <Palette className="w-7 h-7 adm-icon" />
                    Apariencia del panel admin
                </h1>
                <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                    Un solo color de acento para botones, iconos, enlaces activos y sombras de foco en las páginas de{' '}
                    <span className="font-medium text-gray-800">/dashboard/admin</span>. Los fondos claros del sitio no
                    cambian; los anillos de fotos de perfil en el resto de la app no se modifican.
                </p>
            </div>

            <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4">
                <label className="block text-sm font-semibold text-gray-900">Color principal</label>
                <div className="flex flex-wrap items-center gap-3">
                    <input
                        type="color"
                        value={valid ? (hex.startsWith('#') ? hex : `#${hex}`) : DEFAULT_ADMIN_PRIMARY_HEX}
                        onChange={(e) => setHex(e.target.value)}
                        className="h-11 w-16 cursor-pointer rounded-lg border border-gray-200 bg-white p-1"
                        aria-label="Selector de color"
                    />
                    <input
                        type="text"
                        value={hex}
                        onChange={(e) => setHex(e.target.value)}
                        placeholder="#6d28d9"
                        spellCheck={false}
                        className="flex-1 min-w-[10rem] px-3 py-2 rounded-xl border border-gray-200 font-mono text-sm adm-input"
                    />
                </div>
                {!valid && <p className="text-xs text-red-600">Usa un hex de 6 dígitos, por ejemplo #2563eb.</p>}

                <div className="flex flex-wrap gap-2 pt-2">
                    <button
                        type="button"
                        onClick={guardar}
                        disabled={!valid || !token || loading}
                        className="inline-flex items-center gap-2 rounded-xl adm-bg-solid px-4 py-2.5 text-sm font-bold disabled:opacity-50"
                    >
                        <Save className="w-4 h-4" /> Guardar
                    </button>
                    <button
                        type="button"
                        onClick={restablecer}
                        className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-gray-100"
                    >
                        <RotateCcw className="w-4 h-4" /> Restablecer predeterminado
                    </button>
                </div>
                {!token && !loading && (
                    <p className="text-xs text-amber-700">
                        Inicia sesión como admin para guardar cambios globales.
                    </p>
                )}
                {saved && <p className="text-xs font-medium text-emerald-700">Listo: tema aplicado en esta pestaña.</p>}
            </div>
        </div>
    );
}
