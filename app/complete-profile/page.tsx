'use client';

import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { GoPocketLiveLogo } from '@/components/ui/GoPocketLiveLogo';
import { isProfileMissingRequiredData } from '@/lib/auth/requiredProfile';

type ProfilePayload = {
    first_name: string;
    last_name: string;
    nickname: string;
    phone: string;
};

export default function CompleteProfilePage() {
    const searchParams = useSearchParams();
    const redirectTo = searchParams.get('redirectTo') || '/dashboard';
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [email, setEmail] = useState('');
    const [form, setForm] = useState<ProfilePayload>({
        first_name: '',
        last_name: '',
        nickname: '',
        phone: '',
    });

    const lastNameParts = useMemo(
        () =>
            form.last_name
                .trim()
                .split(/\s+/)
                .filter(Boolean),
        [form.last_name]
    );

    useEffect(() => {
        let mounted = true;
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const session = sessionData.session;
            if (!session) {
                window.location.href = `/login?redirectTo=${encodeURIComponent(redirectTo)}`;
                return;
            }
            setEmail(session.user.email || '');
            try {
                await fetch('/api/auth/ensure-profile', {
                    method: 'POST',
                    headers: { authorization: `Bearer ${session.access_token}` },
                }).catch(() => undefined);

                const res = await fetch('/api/profile', {
                    headers: { authorization: `Bearer ${session.access_token}` },
                });
                const data = await res.json().catch(() => ({}));
                const p = (data?.profile || {}) as Record<string, unknown>;
                const meta = (session.user.user_metadata || {}) as Record<string, unknown>;
                const metaStr = (k: string) => (typeof meta[k] === 'string' ? String(meta[k]).trim() : '');
                if (!mounted) return;
                const first = String(p.first_name || metaStr('first_name') || metaStr('given_name') || '').trim();
                const last = String(p.last_name || metaStr('last_name') || metaStr('family_name') || '').trim();
                const nick = String(p.nickname || metaStr('nickname') || '').trim();
                const phone = String(p.phone || metaStr('phone') || '').trim();
                setForm({
                    first_name: first,
                    last_name: last,
                    nickname: nick,
                    phone,
                });
                if (
                    !isProfileMissingRequiredData(
                        {
                            first_name: first,
                            last_name: last,
                            nickname: nick,
                            phone,
                        },
                        session.user.email
                    )
                ) {
                    window.location.href = redirectTo;
                    return;
                }
            } finally {
                if (mounted) setLoading(false);
            }
        };
        void load();
        return () => {
            mounted = false;
        };
    }, [redirectTo]);

    const save = async () => {
        setError('');
        if (!form.first_name.trim() || !form.last_name.trim() || !form.nickname.trim() || !form.phone.trim()) {
            setError('Completa todos los campos obligatorios.');
            return;
        }
        if (lastNameParts.length < 2) {
            setError('Escribe apellido paterno y materno.');
            return;
        }
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) {
            setError('Tu sesión expiró. Inicia sesión de nuevo.');
            return;
        }
        setSaving(true);
        try {
            const res = await fetch('/api/profile', {
                method: 'PUT',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    first_name: form.first_name.trim(),
                    last_name: form.last_name.trim(),
                    nickname: form.nickname.trim(),
                    phone: form.phone.trim(),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(data?.error || 'No se pudo guardar el perfil.');
                return;
            }
            window.location.href = redirectTo;
        } catch {
            setError('Error de red al guardar.');
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="h-10 w-10 animate-spin rounded-full border-4 border-red-500 border-t-transparent" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 flex items-center justify-center px-4 py-8">
            <div className="w-full max-w-lg rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">
                <div className="mb-6 flex justify-center">
                    <GoPocketLiveLogo size="md" />
                </div>
                <h1 className="text-xl font-black text-gray-900 text-center">Completa tu registro</h1>
                <p className="text-xs text-gray-500 text-center mt-1 mb-5">
                    Para continuar necesitamos tus datos de identidad.
                </p>

                <div className="rounded-xl border border-sky-200 bg-sky-50 px-3 py-2.5 text-[12px] text-sky-900 mb-4">
                    Revisa que nombre(s), apellidos y apodo sean correctos. Podrás corregirlos después en Mi perfil si lo necesitas.
                </div>

                {error ? (
                    <div className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">{error}</div>
                ) : null}

                <div className="space-y-3">
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Nombre(s)</label>
                        <input
                            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-2.5 text-sm outline-none focus:border-red-500"
                            value={form.first_name}
                            onChange={(e) => setForm((v) => ({ ...v, first_name: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Apellidos (paterno y materno)</label>
                        <input
                            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-2.5 text-sm outline-none focus:border-red-500"
                            value={form.last_name}
                            onChange={(e) => setForm((v) => ({ ...v, last_name: e.target.value }))}
                            placeholder="Ejemplo: Pérez López"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Apodo</label>
                        <input
                            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-2.5 text-sm outline-none focus:border-red-500"
                            value={form.nickname}
                            onChange={(e) => setForm((v) => ({ ...v, nickname: e.target.value }))}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Correo electrónico</label>
                        <input
                            className="w-full rounded-xl border border-gray-200 bg-gray-100 px-4 py-2.5 text-sm text-gray-600"
                            value={email}
                            readOnly
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1.5">Teléfono</label>
                        <input
                            className="w-full rounded-xl border border-gray-300 bg-gray-50 px-4 py-2.5 text-sm outline-none focus:border-red-500"
                            value={form.phone}
                            onChange={(e) => setForm((v) => ({ ...v, phone: e.target.value }))}
                        />
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => void save()}
                    disabled={saving}
                    className="mt-5 w-full rounded-xl bg-red-600 py-3 text-sm font-bold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                >
                    {saving ? 'Guardando...' : 'Continuar'}
                </button>

                <div className="mt-4 text-center">
                    <Link href="/login" className="text-xs text-gray-500 hover:text-gray-700">
                        Cambiar de cuenta
                    </Link>
                </div>
            </div>
        </div>
    );
}
