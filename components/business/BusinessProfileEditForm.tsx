'use client';

import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { Loader2, Save, ExternalLink, Camera } from 'lucide-react';
import {
    normalizeAvatarRingColor,
    AVATAR_RING_SOLID_KEYS,
    AVATAR_RING_BICOLOR_KEYS,
    AVATAR_RING_HEX,
    AVATAR_RING_BICOLOR_GRADIENT,
    AVATAR_RING_LABELS,
} from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { normalizeBusinessHandle, isValidBusinessHandle } from '@/lib/business/assertBusinessHandleAvailable';
import {
    BUSINESS_HANDLE_CHANGE_COOLDOWN_MS,
    BUSINESS_NAME_CHANGE_COOLDOWN_MS,
    businessCooldownAllowsChange,
    nextBusinessChangeLabel,
} from '@/lib/business/businessProfileLimits';
import { DEFAULT_AVATAR_IMAGE } from '@/lib/social/defaultProfileImages';

export type BusinessDashboardEditRow = {
    id: string;
    name: string;
    handle: string;
    avatar_url?: string | null;
    bio: string | null;
    category: string | null;
    gopocket_seller_id: string | null;
    avatar_ring_color?: string | null;
    business_name_changed_at?: string | null;
    handle_changed_at?: string | null;
    subscription_enabled?: boolean;
    subscription_benefits?: string | null;
    subscription_price_daily?: number | string | null;
    subscription_price_weekly?: number | string | null;
    subscription_price_monthly?: number | string | null;
    subscription_price_six_months?: number | string | null;
};

type Props = {
    profile: BusinessDashboardEditRow;
    accessToken: string;
    onSaved: (p: BusinessDashboardEditRow) => void;
};

type HandleAvail = 'idle' | 'checking' | 'ok' | 'taken' | 'invalid';

export function BusinessProfileEditForm({ profile, accessToken, onSaved }: Props) {
    const [name, setName] = useState(profile.name);
    const [handle, setHandle] = useState(String(profile.handle || '').replace(/^@+/, ''));
    const [bio, setBio] = useState(profile.bio ?? '');
    const [sellerId, setSellerId] = useState(profile.gopocket_seller_id ?? '');
    const [subEnabled, setSubEnabled] = useState(Boolean(profile.subscription_enabled));
    const [subBenefits, setSubBenefits] = useState(profile.subscription_benefits ?? '');
    const [priceDaily, setPriceDaily] = useState(
        profile.subscription_price_daily != null ? String(profile.subscription_price_daily) : ''
    );
    const [priceWeekly, setPriceWeekly] = useState(
        profile.subscription_price_weekly != null ? String(profile.subscription_price_weekly) : ''
    );
    const [priceMonthly, setPriceMonthly] = useState(
        profile.subscription_price_monthly != null ? String(profile.subscription_price_monthly) : ''
    );
    const [priceSix, setPriceSix] = useState(
        profile.subscription_price_six_months != null ? String(profile.subscription_price_six_months) : ''
    );
    const [ringKey, setRingKey] = useState(normalizeAvatarRingColor(profile.avatar_ring_color));
    const [avatarPreview, setAvatarPreview] = useState<string | null>(profile.avatar_url ?? null);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [err, setErr] = useState<string | null>(null);
    const [okMsg, setOkMsg] = useState<string | null>(null);
    const [handleAvail, setHandleAvail] = useState<HandleAvail>('idle');
    const baselineHandle = useRef(normalizeBusinessHandle(profile.handle));
    const handleDebounce = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setName(profile.name);
        setHandle(String(profile.handle || '').replace(/^@+/, ''));
        setBio(profile.bio ?? '');
        setSellerId(profile.gopocket_seller_id ?? '');
        setSubEnabled(Boolean(profile.subscription_enabled));
        setSubBenefits(profile.subscription_benefits ?? '');
        setPriceDaily(profile.subscription_price_daily != null ? String(profile.subscription_price_daily) : '');
        setPriceWeekly(profile.subscription_price_weekly != null ? String(profile.subscription_price_weekly) : '');
        setPriceMonthly(profile.subscription_price_monthly != null ? String(profile.subscription_price_monthly) : '');
        setPriceSix(profile.subscription_price_six_months != null ? String(profile.subscription_price_six_months) : '');
        setRingKey(normalizeAvatarRingColor(profile.avatar_ring_color));
        setAvatarPreview(profile.avatar_url ?? null);
        baselineHandle.current = normalizeBusinessHandle(profile.handle);
        setHandleAvail('idle');
        setErr(null);
        setOkMsg(null);
    }, [
        profile.id,
        profile.name,
        profile.handle,
        profile.bio,
        profile.gopocket_seller_id,
        profile.avatar_ring_color,
        profile.subscription_enabled,
        profile.subscription_benefits,
        profile.subscription_price_daily,
        profile.subscription_price_weekly,
        profile.subscription_price_monthly,
        profile.subscription_price_six_months,
        profile.avatar_url,
    ]);

    const canChangeName = businessCooldownAllowsChange(profile.business_name_changed_at, BUSINESS_NAME_CHANGE_COOLDOWN_MS);
    const canChangeHandle = businessCooldownAllowsChange(profile.handle_changed_at, BUSINESS_HANDLE_CHANGE_COOLDOWN_MS);

    const nextNameLabel = useMemo(() => {
        if (canChangeName || !profile.business_name_changed_at) return '';
        return nextBusinessChangeLabel(profile.business_name_changed_at, BUSINESS_NAME_CHANGE_COOLDOWN_MS);
    }, [canChangeName, profile.business_name_changed_at]);

    const nextHandleLabel = useMemo(() => {
        if (canChangeHandle || !profile.handle_changed_at) return '';
        return nextBusinessChangeLabel(profile.handle_changed_at, BUSINESS_HANDLE_CHANGE_COOLDOWN_MS);
    }, [canChangeHandle, profile.handle_changed_at]);

    const draftNorm = normalizeBusinessHandle(handle);

    const checkHandleRemote = useCallback(async () => {
        const h = normalizeBusinessHandle(handle);
        if (!h || !isValidBusinessHandle(h)) {
            setHandleAvail(h.length === 0 ? 'idle' : 'invalid');
            return;
        }
        if (h === baselineHandle.current) {
            setHandleAvail('ok');
            return;
        }
        setHandleAvail('checking');
        try {
            const qs = new URLSearchParams({ handle: h, exclude: profile.id });
            const res = await fetch(`/api/business-profiles/check-handle?${qs}`, {
                headers: { Authorization: `Bearer ${accessToken}` },
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setHandleAvail('taken');
                return;
            }
            if (j.available) setHandleAvail('ok');
            else setHandleAvail(j.invalid ? 'invalid' : 'taken');
        } catch {
            setHandleAvail('idle');
        }
    }, [accessToken, handle, profile.id]);

    useEffect(() => {
        if (handleDebounce.current) clearTimeout(handleDebounce.current);
        handleDebounce.current = setTimeout(() => {
            void checkHandleRemote();
        }, 450);
        return () => {
            if (handleDebounce.current) clearTimeout(handleDebounce.current);
        };
    }, [handle, checkHandleRemote]);

    const handleSlugPreview = draftNorm || 'tu-empresa';
    const storeUrl = sellerId.trim()
        ? `https://gopocket.com.mx/seller/${encodeURIComponent(sellerId.trim())}`
        : null;

    const submit = async () => {
        setErr(null);
        setOkMsg(null);
        const n = name.trim();
        if (n.length < 2 || n.length > 80) {
            setErr('El nombre debe tener entre 2 y 80 caracteres.');
            return;
        }
        const h = normalizeBusinessHandle(handle);
        if (!isValidBusinessHandle(h)) {
            setErr('El @ solo puede tener letras minúsculas, números, - y _ (2-40 caracteres).');
            return;
        }
        if (h !== baselineHandle.current && handleAvail !== 'ok') {
            setErr('Comprueba que el @ esté disponible antes de guardar.');
            return;
        }
        if (bio.length > 500) {
            setErr('«Sobre la empresa» admite máximo 500 caracteres.');
            return;
        }

        setSaving(true);
        try {
            const parsePrice = (s: string) => {
                const t = s.trim();
                if (!t) return null;
                const n = Number(t.replace(',', '.'));
                return Number.isFinite(n) ? n : NaN;
            };
            const pd = parsePrice(priceDaily);
            const pw = parsePrice(priceWeekly);
            const pm = parsePrice(priceMonthly);
            const ps = parsePrice(priceSix);
            if ([pd, pw, pm, ps].some((x) => x != null && (Number.isNaN(x) || x < 0))) {
                setErr('Los precios de suscripción deben ser números válidos o dejar el campo vacío.');
                return;
            }

            const body: Record<string, unknown> = {
                name: n,
                handle: h,
                bio: bio.trim() || null,
                gopocket_seller_id: sellerId.trim() || null,
                avatar_ring_color: normalizeAvatarRingColor(ringKey),
                subscription_enabled: subEnabled,
                subscription_benefits: subBenefits.trim() || null,
                subscription_price_daily: pd == null || Number.isNaN(pd) ? null : pd,
                subscription_price_weekly: pw == null || Number.isNaN(pw) ? null : pw,
                subscription_price_monthly: pm == null || Number.isNaN(pm) ? null : pm,
                subscription_price_six_months: ps == null || Number.isNaN(ps) ? null : ps,
            };
            const res = await fetch(`/api/business-profiles/${profile.id}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                setErr(typeof j.error === 'string' ? j.error : 'No se pudo guardar');
                return;
            }
            const p = j.profile as BusinessDashboardEditRow;
            if (p?.id) {
                baselineHandle.current = normalizeBusinessHandle(p.handle);
                onSaved(p);
            }
            setOkMsg('Cambios guardados.');
            setTimeout(() => setOkMsg(null), 4000);
        } catch (e: unknown) {
            setErr(e instanceof Error ? e.message : 'Error de red');
        } finally {
            setSaving(false);
        }
    };

    const uploadBusinessAvatar = async (file: File) => {
        setErr(null);
        setOkMsg(null);
        setAvatarUploading(true);
        try {
            const form = new FormData();
            form.append('files', file);
            // No usar `purpose=avatar` aquí: eso actualiza el avatar personal.
            const upRes = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { Authorization: `Bearer ${accessToken}` },
                body: form,
            });
            const upJson = await upRes.json().catch(() => ({}));
            if (!upRes.ok || !upJson.urls?.[0]) {
                setErr(typeof upJson.error === 'string' ? upJson.error : 'No se pudo subir la imagen.');
                return;
            }
            const url = String(upJson.urls[0] || '').trim();
            if (!url) {
                setErr('No se recibió URL de imagen.');
                return;
            }
            const patchRes = await fetch(`/api/business-profiles/${profile.id}`, {
                method: 'PATCH',
                headers: {
                    Authorization: `Bearer ${accessToken}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ avatar_url: url }),
            });
            const patchJson = await patchRes.json().catch(() => ({}));
            if (!patchRes.ok) {
                setErr(typeof patchJson.error === 'string' ? patchJson.error : 'No se pudo guardar el logo del negocio.');
                return;
            }
            const nextProfile = (patchJson.profile as BusinessDashboardEditRow | undefined) ?? {
                ...profile,
                avatar_url: url,
            };
            setAvatarPreview(nextProfile.avatar_url ?? url);
            onSaved(nextProfile);
            setOkMsg('Foto de empresa actualizada.');
            setTimeout(() => setOkMsg(null), 3500);
        } catch (e: unknown) {
            setErr(e instanceof Error ? e.message : 'Error de red al subir imagen.');
        } finally {
            setAvatarUploading(false);
        }
    };

    return (
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-5">
            <div>
                <h2 className="text-lg font-black text-gray-900 tracking-tight">Editar empresa</h2>
                <p className="text-xs text-gray-500 mt-1">
                    Nombre (máx. cada 30 días, sin duplicar), @ (cada 15 días), tienda GoPocket, color del anillo del avatar y
                    texto «Sobre la empresa».
                </p>
            </div>

            <div className="rounded-xl border border-sky-200 bg-sky-50/90 px-3 py-2.5 text-[12px] text-sky-950 leading-relaxed">
                <strong className="font-bold">Importante:</strong> las suscripciones PocketCash y la audiencia de cada post
                (público / seguidores / suscriptores) <strong className="font-bold">solo existen en el muro del negocio</strong>, la
                URL <code className="text-[11px] bg-white/80 px-1 rounded">/negocio/tu-empresa</code>.{' '}
                <strong>No</strong> aparecen en tu perfil de persona (<code className="text-[11px] bg-white/80 px-1 rounded">/perfil/…</code>) ni en el feed del dashboard.
                Tras guardar aquí, abre el muro con el enlace de abajo para publicar y ver planes.
            </div>

            {err ? (
                <div className="rounded-xl bg-red-50 border border-red-100 text-red-800 text-sm px-3 py-2">{err}</div>
            ) : null}
            {okMsg ? (
                <div className="rounded-xl bg-emerald-50 border border-emerald-100 text-emerald-900 text-sm px-3 py-2">
                    {okMsg}
                </div>
            ) : null}

            <div className="flex items-center gap-3">
                <ProfileAvatarRingFrame variant="profile" colorKey={ringKey} className="h-14 w-14 shrink-0 shadow">
                    <img src={avatarPreview || DEFAULT_AVATAR_IMAGE} alt="" className="h-full w-full object-cover" />
                </ProfileAvatarRingFrame>
                <div className="min-w-0">
                    <p className="text-xs text-gray-500">
                        Cambia el logo/foto de empresa aquí. Se refleja para dueño y espectadores en el muro del negocio.
                    </p>
                    <label className="mt-2 inline-flex items-center gap-2 rounded-xl bg-pink-600 hover:bg-pink-700 px-3 py-1.5 text-xs font-semibold text-white cursor-pointer">
                        {avatarUploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                        {avatarUploading ? 'Subiendo…' : 'Cambiar foto de empresa'}
                        <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            disabled={avatarUploading}
                            onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) void uploadBusinessAvatar(f);
                                e.currentTarget.value = '';
                            }}
                        />
                    </label>
                </div>
            </div>

            <div>
                <p className="text-xs font-semibold text-gray-700 mb-2">Color del anillo</p>
                <div className="flex flex-wrap gap-1.5">
                    {AVATAR_RING_SOLID_KEYS.map((key) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setRingKey(key)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-medium ${
                                ringKey === key ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200'
                            }`}
                        >
                            <span
                                className="inline-block h-3.5 w-3.5 rounded-full mr-1 align-middle"
                                style={{ backgroundColor: AVATAR_RING_HEX[key] }}
                            />
                            {AVATAR_RING_LABELS[key]}
                        </button>
                    ))}
                </div>
                <div className="flex flex-wrap gap-1.5 mt-2">
                    {AVATAR_RING_BICOLOR_KEYS.map((key) => (
                        <button
                            key={key}
                            type="button"
                            onClick={() => setRingKey(key)}
                            className={`rounded-lg border px-2 py-1 text-[10px] font-medium ${
                                ringKey === key ? 'border-gray-900 ring-1 ring-gray-900' : 'border-gray-200'
                            }`}
                        >
                            <span
                                className="inline-block h-3.5 w-3.5 rounded-full mr-1 align-middle ring-1 ring-white"
                                style={{ background: AVATAR_RING_BICOLOR_GRADIENT[key] }}
                            />
                            {AVATAR_RING_LABELS[key]}
                        </button>
                    ))}
                </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1">Nombre de la empresa</label>
                <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    disabled={!canChangeName}
                    maxLength={80}
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm disabled:bg-gray-50 disabled:text-gray-500"
                />
                {!canChangeName ? (
                    <p className="text-[11px] text-amber-700 mt-1">
                        Podrás volver a cambiar el nombre el {nextNameLabel || 'cuando cumpla el plazo de 30 días'}.
                    </p>
                ) : (
                    <p className="text-[11px] text-gray-400 mt-1">No puede coincidir exactamente con el nombre de otro negocio.</p>
                )}
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1">@ de la empresa (URL pública)</label>
                <div className="flex items-center gap-2">
                    <span className="text-gray-400 text-sm">@</span>
                    <input
                        type="text"
                        value={handle}
                        onChange={(e) => setHandle(e.target.value.replace(/\s+/g, '').toLowerCase())}
                        disabled={!canChangeHandle}
                        maxLength={40}
                        className="flex-1 rounded-xl border border-gray-200 px-3 py-2 text-sm font-mono disabled:bg-gray-50"
                    />
                </div>
                <p className="text-[11px] text-gray-500 mt-1">
                    Tu muro:{' '}
                    <Link href={`/negocio/${encodeURIComponent(handleSlugPreview)}`} className="text-pink-600 font-semibold underline">
                        /negocio/{handleSlugPreview}
                    </Link>
                </p>
                {!canChangeHandle ? (
                    <p className="text-[11px] text-amber-700 mt-1">
                        Podrás volver a cambiar el @ el {nextHandleLabel || 'cuando cumpla el plazo de 15 días'}.
                    </p>
                ) : null}
                {canChangeHandle ? (
                    <p className="text-[11px] mt-1 text-gray-500">
                        {handleAvail === 'checking' ? 'Comprobando…' : null}
                        {handleAvail === 'ok' ? '✓ Disponible' : null}
                        {handleAvail === 'taken' ? '✗ No disponible' : null}
                        {handleAvail === 'invalid' ? '✗ Formato inválido' : null}
                    </p>
                ) : null}
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1">Sobre la empresa</label>
                <textarea
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    rows={5}
                    maxLength={500}
                    placeholder="Describe tu negocio, horarios, ubicación…"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm resize-y min-h-[100px]"
                />
                <p className="text-[11px] text-gray-400 mt-1">{bio.length}/500</p>
            </div>

            <div className="rounded-xl border border-amber-100 bg-amber-50/50 p-4 space-y-3">
                <p className="text-sm font-bold text-gray-900">Suscripciones PocketCash (muro de empresa)</p>
                <p className="text-[11px] text-gray-600 leading-relaxed">
                    El visitante paga el precio en MXN (PocketCash); la plataforma aplica comisión tipo regalos en posts y el
                    negocio recibe el neto. «Seguidores» en el muro son quienes siguen tu cuenta personal (dueña del negocio), no
                    «amigos».
                </p>
                <Link
                    href={`/negocio/${encodeURIComponent(String(profile.handle || '').replace(/^@+/, ''))}`}
                    className="inline-flex text-[11px] font-bold text-amber-900 underline underline-offset-2 hover:text-amber-950"
                >
                    Abrir muro público del negocio (ahí publicas y eliges audiencia)
                </Link>
                <label className="flex items-center gap-2 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={subEnabled}
                        onChange={(e) => setSubEnabled(e.target.checked)}
                        className="rounded border-gray-300"
                    />
                    <span className="text-sm font-semibold text-gray-800">Activar suscripciones en el perfil público</span>
                </label>
                <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Beneficios para suscriptores</label>
                    <textarea
                        value={subBenefits}
                        onChange={(e) => setSubBenefits(e.target.value)}
                        rows={3}
                        maxLength={2000}
                        placeholder="Ej. descuentos exclusivos, contenido anticipado…"
                        className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm resize-y min-h-[72px]"
                    />
                    <p className="text-[11px] text-gray-400 mt-1">{subBenefits.length}/2000</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Precio 1 día (MXN)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            value={priceDaily}
                            onChange={(e) => setPriceDaily(e.target.value)}
                            placeholder="Vacío = no ofrecer"
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Precio 1 semana (MXN)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            value={priceWeekly}
                            onChange={(e) => setPriceWeekly(e.target.value)}
                            placeholder="Vacío = no ofrecer"
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Precio 1 mes (MXN)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            value={priceMonthly}
                            onChange={(e) => setPriceMonthly(e.target.value)}
                            placeholder="Vacío = no ofrecer"
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Precio 6 meses (MXN)</label>
                        <input
                            type="text"
                            inputMode="decimal"
                            value={priceSix}
                            onChange={(e) => setPriceSix(e.target.value)}
                            placeholder="Vacío = no ofrecer"
                            className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm"
                        />
                    </div>
                </div>
            </div>

            <div>
                <label className="block text-sm font-semibold text-gray-800 mb-1">ID de vendedor GoPocket (tienda)</label>
                <input
                    type="text"
                    value={sellerId}
                    onChange={(e) => setSellerId(e.target.value.trim())}
                    placeholder="ej. slug de tu tienda en gopocket.com.mx/seller/…"
                    className="w-full rounded-xl border border-gray-200 px-3 py-2 text-sm font-mono"
                />
                <p className="text-[11px] text-gray-500 mt-1">
                    En el perfil público, «Ver artículos» abrirá tu tienda. «Gestionar catálogo» abre la publicación en GoPocket.
                </p>
                {storeUrl ? (
                    <a
                        href={storeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-pink-600 mt-2 hover:underline"
                    >
                        Probar enlace a tienda <ExternalLink className="w-3 h-3" />
                    </a>
                ) : null}
            </div>

            <button
                type="button"
                onClick={() => void submit()}
                disabled={saving}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gray-900 text-white font-bold text-sm px-5 py-2.5 hover:bg-gray-800 disabled:opacity-50"
            >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                {saving ? 'Guardando…' : 'Guardar cambios'}
            </button>
        </div>
    );
}
