'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import type { PromotionSubject } from '@/lib/ads/promotionSubjects';
import { PROMOTION_SUBJECT_OPTIONS } from '@/lib/ads/promotionSubjects';
import {
    Megaphone, Eye, MousePointer, BarChart2, Power, CheckCircle,
    XCircle, AlertTriangle, RefreshCw, DollarSign, TrendingUp,
    Wallet, Globe, Radio, Loader2, ToggleLeft, ToggleRight,
    BadgeCheck, Clock, Heart, MessageCircle, ImagePlus, Plus, Target,
    SlidersHorizontal, X, Sparkles,
} from 'lucide-react';

interface Campaign {
    id: string;
    /** Promoción gratuita creada desde este panel (no debita PocketCash) */
    is_platform_promo?: boolean;
    title: string;
    caption?: string;
    content_url: string;
    advertiser_name?: string;
    advertiser_id?: string;
    objective: string;
    budget_mxn: number;
    budget_spent: number;
    billing_model: string;
    approval_status: string;
    admin_note?: string;
    is_active: boolean;
    impressions: number;
    clicks: number;
    reaction_count?: number;
    comment_count?: number;
    show_in_feed: boolean;
    show_in_live_sidebar: boolean;
    created_at: string;
    promotion_subject?: string | null;
    promotion_ref?: string | null;
}

interface AdsConfig {
    auto_approve: boolean;
    billing_model: 'fixed' | 'per_impression';
    cpi: number;
}

const OBJ_LABELS: Record<string, string> = {
    impressions:     '👁️ Visibilidad',
    clicks:          '👆 Clicks',
    profile_traffic: '🧑 Perfil',
    messages:        '💬 Mensajes',
    reactions:       '❤️ Reacciones',
};

const PROMO_OBJECTIVES: { id: string; label: string }[] = [
    { id: 'impressions', label: 'Más visibilidad' },
    { id: 'clicks', label: 'Más clicks' },
    { id: 'profile_traffic', label: 'Tráfico a perfil' },
    { id: 'messages', label: 'Más mensajes' },
    { id: 'reactions', label: 'Más reacciones' },
];

export default function AdminPublicidadPage() {
    const [campaigns, setCampaigns]     = useState<Campaign[]>([]);
    const [config, setConfig]           = useState<AdsConfig>({ auto_approve: false, billing_model: 'fixed', cpi: 0.05 });
    const [loading, setLoading]         = useState(true);
    const [saving, setSaving]           = useState(false);
    const [activeTab, setActiveTab]     = useState<'pending' | 'all'>('pending');
    const [noteModal, setNoteModal]     = useState<{ id: string; title: string } | null>(null);
    const [noteText, setNoteText]       = useState('');
    const [actionLoading, setActionLoading] = useState<string | null>(null);

    const promoFileRef = useRef<HTMLInputElement>(null);
    /** Vista previa con blob: — revocar al cambiar archivo o desmontar */
    const promoPreviewBlobUrlRef = useRef<string | null>(null);
    const promoImagePickGenRef = useRef(0);
    const [promoCaption, setPromoCaption] = useState('');
    const [promoTitle, setPromoTitle] = useState('');
    const [promoSubtitle, setPromoSubtitle] = useState('');
    const [promoTargetUrl, setPromoTargetUrl] = useState('');
    const [promoCtaText, setPromoCtaText] = useState('Ver más');
    const [promoDurationSecs, setPromoDurationSecs] = useState(10);
    const [promoFrequencyMins, setPromoFrequencyMins] = useState(5);
    const [promoAdvertiserName, setPromoAdvertiserName] = useState('');
    const [promoPriority, setPromoPriority] = useState(2);
    const [promoObjective, setPromoObjective] = useState('impressions');
    const [promoShowFeed, setPromoShowFeed] = useState(true);
    const [promoShowSidebar, setPromoShowSidebar] = useState(true);
    const [promoImageFile, setPromoImageFile] = useState<File | null>(null);
    const [promoImagePreview, setPromoImagePreview] = useState('');
    const [promoUploading, setPromoUploading] = useState(false);
    const [promoCreating, setPromoCreating] = useState(false);
    const [promoError, setPromoError] = useState('');
    const [promoSuccess, setPromoSuccess] = useState('');
    const [promoPromotionSubject, setPromoPromotionSubject] = useState<PromotionSubject>('creative');
    const [promoPromotionRef, setPromoPromotionRef] = useState('');

    const getToken = async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || '';
    };

    const loadData = useCallback(async () => {
        try {
            const token = await getToken();
            const res = await fetch('/api/ads/manage?scope=all', { headers: { authorization: `Bearer ${token}` } });
            const data = await res.json();
            setCampaigns(data.campaigns || []);
            setConfig(data.config ?? { auto_approve: false, billing_model: 'fixed', cpi: 0.05 });
        } catch { }
        setLoading(false);
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    useEffect(() => {
        return () => {
            if (promoPreviewBlobUrlRef.current) {
                URL.revokeObjectURL(promoPreviewBlobUrlRef.current);
                promoPreviewBlobUrlRef.current = null;
            }
        };
    }, []);

    const postAction = async (body: Record<string, unknown>) => {
        const token = await getToken();
        const res = await fetch('/api/ads/manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify(body),
        });
        return res.json();
    };

    const handleApprove = async (id: string) => {
        setActionLoading(id + '-approve');
        await postAction({ action: 'approve', id });
        await loadData();
        setActionLoading(null);
    };

    const handleReject = async (id: string, note?: string) => {
        setActionLoading(id + '-reject');
        await postAction({ action: 'reject', id, admin_note: note || 'No cumple con los requisitos de publicidad.' });
        await loadData();
        setActionLoading(null);
    };

    const handleNeedsRevision = async () => {
        if (!noteModal || !noteText.trim()) return;
        setActionLoading(noteModal.id + '-revision');
        await postAction({ action: 'needs_revision', id: noteModal.id, admin_note: noteText });
        setNoteModal(null);
        setNoteText('');
        await loadData();
        setActionLoading(null);
    };

    const handleFinalize = async (id: string) => {
        if (!confirm('¿Finalizar esta campaña? Se pausará de inmediato.')) return;
        setActionLoading(id + '-finalize');
        await postAction({ action: 'finalize', id });
        await loadData();
        setActionLoading(null);
    };

    const saveConfig = async (updates: Partial<AdsConfig>) => {
        setSaving(true);
        const newConfig = { ...config, ...updates };
        setConfig(newConfig as AdsConfig);
        await postAction({ action: 'set_config', ...updates });
        setSaving(false);
    };

    const clearPromoImage = useCallback(() => {
        if (promoPreviewBlobUrlRef.current) {
            URL.revokeObjectURL(promoPreviewBlobUrlRef.current);
            promoPreviewBlobUrlRef.current = null;
        }
        setPromoImageFile(null);
        setPromoImagePreview('');
        if (promoFileRef.current) promoFileRef.current.value = '';
    }, []);

    const handlePromoImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const input = e.target;
        if (!file) return;

        const mime = (file.type || '').toLowerCase();
        const looksImage =
            mime.startsWith('image/') ||
            /\.(jpe?g|jfif|pjpeg|png|gif|webp|bmp|svg|avif)$/i.test(file.name);
        if (!looksImage) {
            setPromoError('Solo imágenes (JPG, PNG, WebP, GIF…)');
            input.value = '';
            return;
        }
        if (mime === 'image/heic' || mime === 'image/heif' || /\.(heic|heif)$/i.test(file.name)) {
            setPromoError('HEIC/HEIF no se muestra en el navegador. Exporta como JPG o PNG.');
            input.value = '';
            return;
        }
        if (mime === 'image/tiff' || /\.(tif|tiff)$/i.test(file.name)) {
            setPromoError('TIFF no se muestra en la vista previa del navegador. Exporta como JPG o PNG.');
            input.value = '';
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setPromoError('Máximo 10MB');
            input.value = '';
            return;
        }

        setPromoError('');
        promoImagePickGenRef.current += 1;
        const gen = promoImagePickGenRef.current;
        const objectUrl = URL.createObjectURL(file);
        const probe = new window.Image();
        probe.onload = () => {
            if (gen !== promoImagePickGenRef.current) {
                URL.revokeObjectURL(objectUrl);
                return;
            }
            if (promoPreviewBlobUrlRef.current) {
                URL.revokeObjectURL(promoPreviewBlobUrlRef.current);
            }
            promoPreviewBlobUrlRef.current = objectUrl;
            setPromoImageFile(file);
            setPromoImagePreview(objectUrl);
        };
        probe.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            if (gen !== promoImagePickGenRef.current) return;
            setPromoError(
                'El navegador no puede mostrar esta imagen (p. ej. JPG en modo CMYK, archivo dañado o formato poco habitual). ' +
                    'Exporta como JPG o PNG en color RGB desde tu editor o app de fotos.'
            );
            input.value = '';
        };
        probe.src = objectUrl;
    };

    const uploadPromoImage = async (): Promise<string> => {
        if (!promoImageFile) throw new Error('Selecciona una imagen');
        setPromoUploading(true);
        try {
            const token = await getToken();
            const formData = new FormData();
            formData.append('file', promoImageFile);
            formData.append('folder', 'live-ads');
            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: formData,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error((data as { error?: string }).error || 'Error al subir imagen');
            const url = (data as { url?: string }).url;
            if (!url) throw new Error('Sin URL de imagen');
            return url;
        } finally {
            setPromoUploading(false);
        }
    };

    const handleCreatePlatformPromo = async () => {
        if (promoPromotionSubject === 'creative') {
            if (!promoTitle.trim()) {
                setPromoError('Título requerido');
                return;
            }
            if (!promoImageFile) {
                setPromoError('Imagen requerida para anuncio creativo');
                return;
            }
        } else if (!promoPromotionRef.trim()) {
            setPromoError('Pega el enlace o UUID de la entidad a promocionar.');
            return;
        }
        setPromoCreating(true);
        setPromoError('');
        setPromoSuccess('');
        try {
            let contentUrl: string | undefined;
            if (promoPromotionSubject === 'creative') {
                contentUrl = await uploadPromoImage();
            }
            const token = await getToken();
            const res = await fetch('/api/ads/manage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    action: 'create_platform_promo',
                    promotion_subject: promoPromotionSubject,
                    promotion_ref: promoPromotionSubject === 'creative' ? null : promoPromotionRef.trim(),
                    title: promoTitle.trim() || undefined,
                    subtitle: promoSubtitle.trim() || null,
                    caption: promoCaption.trim() || null,
                    ...(promoPromotionSubject === 'creative' && contentUrl ? { content_url: contentUrl } : {}),
                    target_url: promoTargetUrl.trim() || null,
                    cta_text: promoCtaText.trim() || 'Ver más',
                    duration_secs: promoDurationSecs,
                    frequency_mins: promoFrequencyMins,
                    advertiser_name: promoAdvertiserName.trim() || 'GoPocket',
                    priority: promoPriority,
                    objective: promoObjective,
                    show_in_feed: promoShowFeed,
                    show_in_live_sidebar: promoShowSidebar,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error((data as { error?: string }).error || 'No se pudo crear la campaña');
            setPromoSuccess('Campaña gratuita creada y activa. Mismo comportamiento que la publicidad de pago.');
            setPromoCaption('');
            setPromoTitle('');
            setPromoSubtitle('');
            setPromoTargetUrl('');
            setPromoCtaText('Ver más');
            setPromoDurationSecs(10);
            setPromoFrequencyMins(5);
            setPromoAdvertiserName('');
            setPromoPriority(2);
            setPromoObjective('impressions');
            setPromoShowFeed(true);
            setPromoShowSidebar(true);
            setPromoPromotionSubject('creative');
            setPromoPromotionRef('');
            clearPromoImage();
            await loadData();
            setTimeout(() => setPromoSuccess(''), 6000);
        } catch (e: unknown) {
            setPromoError(e instanceof Error ? e.message : 'Error');
        } finally {
            setPromoCreating(false);
        }
    };

    const ctr = (c: Campaign) => c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0';
    const pct = (c: Campaign) => c.budget_mxn > 0 ? Math.min(100, ((c.budget_spent ?? 0) / c.budget_mxn) * 100) : 0;

    const pending = campaigns.filter(c => c.approval_status === 'pending');
    const allActive = campaigns.filter(c => c.approval_status === 'approved');
    const displayed = activeTab === 'pending' ? pending : allActive;

    const totalImpressions = campaigns.reduce((s, c) => s + (c.impressions || 0), 0);
    const totalClicks = campaigns.reduce((s, c) => s + (c.clicks || 0), 0);
    const totalReactions = campaigns.reduce((s, c) => s + (c.reaction_count || 0), 0);
    const totalComments = campaigns.reduce((s, c) => s + (c.comment_count || 0), 0);
    const totalSpent = campaigns.reduce((s, c) => s + (c.budget_spent || 0), 0);
    const totalBudget = campaigns.reduce((s, c) => s + (c.budget_mxn || 0), 0);

    return (
        <div className="p-6 max-w-6xl">
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Megaphone className="w-6 h-6 adm-icon" /> Admin Publicidad
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">Modera campañas, configura el sistema y visualiza reportes</p>
                </div>
                <button onClick={loadData} className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 transition-colors">
                    <RefreshCw className="w-4 h-4 text-gray-600" />
                </button>
            </div>

            {/* ── SECCIÓN A: Configuración ──────────────────────────────────── */}
            <div className="bg-white border border-gray-200 rounded-2xl p-5 mb-6">
                <h2 className="text-sm font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <BadgeCheck className="w-4 h-4 adm-icon" /> Configuración del sistema
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {/* Auto-approve toggle */}
                    <div className="flex items-center justify-between p-4 bg-gray-50 rounded-xl">
                        <div>
                            <p className="text-sm font-bold text-gray-800">Aprobación automática</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {config.auto_approve ? 'ON — Se aprueba al publicar' : 'OFF — Revisión manual requerida'}
                            </p>
                        </div>
                        <button
                            onClick={() => saveConfig({ auto_approve: !config.auto_approve })}
                            disabled={saving}
                            className="flex-shrink-0 transition-opacity disabled:opacity-50">
                            {config.auto_approve
                                ? <ToggleRight className="w-10 h-10 text-green-500" />
                                : <ToggleLeft className="w-10 h-10 text-gray-400" />}
                        </button>
                    </div>

                    {/* Billing model */}
                    <div className="p-4 bg-gray-50 rounded-xl">
                        <p className="text-sm font-bold text-gray-800 mb-2">Modelo de cobro</p>
                        <div className="grid grid-cols-2 gap-2">
                            {(['fixed', 'per_impression'] as const).map(m => (
                                <button key={m} onClick={() => saveConfig({ billing_model: m })}
                                    className={`text-xs font-bold py-2 px-3 rounded-lg transition-all ${config.billing_model === m
                                        ? 'adm-tab-active shadow'
                                        : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-100'}`}>
                                    {m === 'fixed' ? '💰 Presupuesto fijo' : '📊 Por impresión'}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* CPI */}
                    <div className="p-4 bg-gray-50 rounded-xl">
                        <p className="text-sm font-bold text-gray-800 mb-2">Costo por impresión (CPI)</p>
                        <div className="flex items-center gap-2">
                            <span className="text-gray-400 text-sm">$</span>
                            <input
                                type="number" step="0.01" min="0.01"
                                value={config.cpi}
                                onChange={e => setConfig(prev => ({ ...prev, cpi: parseFloat(e.target.value) || 0.05 }))}
                                onBlur={e => saveConfig({ cpi: parseFloat(e.target.value) || 0.05 })}
                                disabled={config.billing_model !== 'per_impression'}
                                className="flex-1 border border-gray-200 rounded-lg px-2 py-1.5 text-sm outline-none disabled:opacity-40 disabled:bg-gray-100 adm-input"
                            />
                            <span className="text-gray-400 text-xs">MXN/imp.</span>
                        </div>
                        {config.billing_model !== 'per_impression' && (
                            <p className="text-[10px] text-gray-400 mt-1">Activa "Por impresión" para editar.</p>
                        )}
                    </div>
                </div>
            </div>

            {/* ── PANEL: Publicidad gratuita (solo admin, sin PocketCash) ───────── */}
            <div className="bg-gradient-to-br from-[var(--admin-p-softer)] to-white border adm-border rounded-2xl p-5 mb-6 shadow-sm">
                <div className="flex items-start gap-3 mb-4">
                    <div className="p-2 rounded-xl bg-white shadow-sm adm-border-light border">
                        <Sparkles className="w-5 h-5 adm-icon" />
                    </div>
                    <div>
                        <h2 className="text-sm font-bold text-gray-900 flex items-center gap-2">
                            Publicidad gratuita (plataforma)
                        </h2>
                        <p className="text-[11px] text-gray-600 mt-0.5 leading-relaxed">
                            Crea campañas <strong>sin costo</strong> para el usuario. Rotan en el muro y en el live igual que las de pago.
                            La contratación desde el perfil del usuario no cambia.
                        </p>
                    </div>
                </div>

                {promoSuccess && (
                    <div className="mb-3 text-xs font-medium text-emerald-800 bg-emerald-100/80 border border-emerald-200 rounded-xl px-3 py-2">
                        {promoSuccess}
                    </div>
                )}
                {promoError && (
                    <div className="mb-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
                        {promoError}
                    </div>
                )}

                <div className="bg-white/90 adm-border-light border rounded-xl p-4 space-y-4">
                    <div>
                        <label className="text-[11px] font-bold text-gray-700 mb-1 block">Comentario del anuncio</label>
                        <textarea
                            value={promoCaption}
                            onChange={(e) => setPromoCaption(e.target.value)}
                            rows={2}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none resize-none adm-input"
                            placeholder="Texto que verán en el feed…"
                        />
                    </div>
                    <div>
                        <label className="text-[11px] font-bold text-gray-700 mb-1 block">Nombre visible</label>
                        <input
                            value={promoAdvertiserName}
                            onChange={(e) => setPromoAdvertiserName(e.target.value)}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input"
                            placeholder="Marca o título del anunciante (ej. GoPocket, evento…)"
                            maxLength={80}
                        />
                    </div>

                    <div>
                        <label className="text-[11px] font-bold text-gray-700 mb-1 block">Tipo de promoción</label>
                        <select
                            value={promoPromotionSubject}
                            onChange={(e) => setPromoPromotionSubject(e.target.value as PromotionSubject)}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input bg-white"
                        >
                            {PROMOTION_SUBJECT_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-[10px] text-gray-500 mt-1">
                            {PROMOTION_SUBJECT_OPTIONS.find((x) => x.id === promoPromotionSubject)?.hint}
                        </p>
                    </div>

                    {promoPromotionSubject !== 'creative' && (
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Enlace o UUID *</label>
                            <textarea
                                value={promoPromotionRef}
                                onChange={(e) => setPromoPromotionRef(e.target.value)}
                                rows={2}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none resize-none adm-input"
                                placeholder="Pega la URL de GoPocket (canal, post, video, negocio) o solo el UUID"
                            />
                        </div>
                    )}

                    <input
                        ref={promoFileRef}
                        type="file"
                        accept="image/png,image/jpeg,image/jpg,image/pjpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.jfif,.webp,.gif,.bmp,.avif"
                        className="hidden"
                        onChange={handlePromoImageSelect}
                    />
                    <div className={promoPromotionSubject !== 'creative' ? 'opacity-60' : ''}>
                        <label className="text-[11px] font-bold text-gray-700 mb-1 block">
                            Imagen {promoPromotionSubject === 'creative' ? '*' : '(solo creativo)'}
                        </label>
                        {promoImagePreview ? (
                            <div className="flex items-start gap-3">
                                <div className="relative w-28 h-28 rounded-xl overflow-hidden bg-gray-100 border border-gray-200">
                                    <img
                                        key={promoImagePreview}
                                        src={promoImagePreview}
                                        alt=""
                                        className="w-full h-full object-cover"
                                        onError={() =>
                                            setPromoError(
                                                'No se pudo mostrar la vista previa. Prueba JPG o PNG en RGB (no CMYK).'
                                            )
                                        }
                                    />
                                    <button
                                        type="button"
                                        onClick={clearPromoImage}
                                        className="absolute top-1 right-1 bg-red-600 text-white rounded-full p-1 hover:bg-red-700"
                                        aria-label="Quitar imagen"
                                    >
                                        <X className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => promoFileRef.current?.click()}
                                    className="text-xs adm-text font-semibold underline"
                                >
                                    Cambiar imagen
                                </button>
                            </div>
                        ) : (
                            <button
                                type="button"
                                onClick={() => promoFileRef.current?.click()}
                                className="w-full h-36 border-2 border-dashed adm-border rounded-xl flex flex-col items-center justify-center gap-1 adm-hover-softer"
                            >
                                <ImagePlus className="w-7 h-7 adm-icon" />
                                <span className="text-xs text-gray-600">Subir imagen (máx. 10MB)</span>
                            </button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">
                                Título {promoPromotionSubject === 'creative' ? '*' : '(opcional)'}
                            </label>
                            <input
                                value={promoTitle}
                                onChange={(e) => setPromoTitle(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input"
                                placeholder="Ej. Nuevo lanzamiento"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Subtítulo</label>
                            <input
                                value={promoSubtitle}
                                onChange={(e) => setPromoSubtitle(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">URL de destino</label>
                            <input
                                value={promoTargetUrl}
                                onChange={(e) => setPromoTargetUrl(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input"
                                placeholder="https://…"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Texto del botón</label>
                            <input
                                value={promoCtaText}
                                onChange={(e) => setPromoCtaText(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm outline-none adm-input"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Duración (seg.)</label>
                            <input
                                type="number"
                                min={5}
                                max={120}
                                value={promoDurationSecs}
                                onChange={(e) => setPromoDurationSecs(Number(e.target.value) || 10)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Frecuencia (min)</label>
                            <input
                                type="number"
                                min={1}
                                max={60}
                                value={promoFrequencyMins}
                                onChange={(e) => setPromoFrequencyMins(Number(e.target.value) || 5)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm"
                            />
                        </div>
                        <div>
                            <label className="text-[11px] font-bold text-gray-700 mb-1 block">Prioridad</label>
                            <input
                                type="number"
                                min={1}
                                max={10}
                                value={promoPriority}
                                onChange={(e) => setPromoPriority(Number(e.target.value) || 1)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="text-[11px] font-bold text-gray-700 mb-2 flex items-center gap-1">
                            <Target className="w-3.5 h-3.5" /> Objetivo (mismo reporte que publicidad de pago)
                        </label>
                        <div className="flex flex-wrap gap-2">
                            {PROMO_OBJECTIVES.map((o) => (
                                <button
                                    key={o.id}
                                    type="button"
                                    onClick={() => setPromoObjective(o.id)}
                                    className={`text-[11px] font-bold px-3 py-1.5 rounded-lg border transition-all ${
                                        promoObjective === o.id
                                            ? 'adm-tab-active border-[var(--admin-p)]'
                                            : 'bg-white border-gray-200 text-gray-600 hover:border-[var(--admin-p-border)]'
                                    }`}
                                >
                                    {o.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div>
                        <label className="text-[11px] font-bold text-gray-700 mb-2 flex items-center gap-1">
                            <SlidersHorizontal className="w-3.5 h-3.5" /> Ubicación
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                            <label
                                className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-[11px] ${
                                    promoShowFeed ? 'border-blue-400 bg-blue-50' : 'border-gray-200'
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={promoShowFeed}
                                    onChange={(e) => setPromoShowFeed(e.target.checked)}
                                    className="rounded"
                                />
                                <Globe className="w-4 h-4 text-blue-500 shrink-0" />
                                Muro global
                            </label>
                            <label
                                className={`flex items-center gap-2 p-2.5 rounded-xl border cursor-pointer text-[11px] ${
                                    promoShowSidebar ? 'border-red-300 bg-red-50' : 'border-gray-200'
                                }`}
                            >
                                <input
                                    type="checkbox"
                                    checked={promoShowSidebar}
                                    onChange={(e) => setPromoShowSidebar(e.target.checked)}
                                    className="rounded"
                                />
                                <Radio className="w-4 h-4 text-red-500 shrink-0" />
                                Panel del live
                            </label>
                        </div>
                    </div>

                    <div className="rounded-xl border border-dashed adm-border bg-gray-50/90 p-4 space-y-3">
                        <p className="text-[10px] font-extrabold uppercase tracking-wide text-gray-500 flex items-center gap-1.5">
                            <Eye className="w-3.5 h-3.5" /> Vista previa (así se verá en menú / franja)
                        </p>
                        <div className="rounded-2xl border border-gray-200 bg-white overflow-hidden shadow-sm max-w-sm mx-auto">
                            <div className="flex items-center justify-between px-2 py-1.5 border-b border-gray-100 bg-gray-50/80">
                                <span className="text-[9px] font-bold uppercase tracking-wide text-gray-400">Publicidad</span>
                            </div>
                            <div className="aspect-square w-full max-h-48 mx-auto bg-gray-100 overflow-hidden">
                                {promoImagePreview ? (
                                    <img src={promoImagePreview} alt="" className="w-full h-full object-cover" />
                                ) : (
                                    <div className="w-full h-full flex items-center justify-center text-[11px] text-gray-400 font-medium px-4 text-center">
                                        Sube una imagen para ver la miniatura
                                    </div>
                                )}
                            </div>
                            <div className="px-3 py-2.5 space-y-1">
                                <p className="text-[9px] text-gray-400 font-semibold uppercase tracking-wide">
                                    {(promoAdvertiserName || 'GoPocket').trim() || 'GoPocket'}
                                </p>
                                <p className="text-xs font-bold text-gray-900 leading-snug">
                                    {promoTitle.trim() || 'Título del anuncio'}
                                </p>
                                {promoSubtitle.trim() ? (
                                    <p className="text-[11px] text-gray-600 leading-snug">{promoSubtitle.trim()}</p>
                                ) : null}
                                {promoCaption.trim() ? (
                                    <p className="text-[11px] text-gray-500 line-clamp-2 leading-snug">{promoCaption.trim()}</p>
                                ) : null}
                                <div className="mt-2 w-full flex items-center justify-center gap-1.5 bg-pink-600 text-white text-[11px] font-bold py-2 rounded-xl opacity-90 pointer-events-none">
                                    {(promoCtaText || 'Ver más').trim() || 'Ver más'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => void handleCreatePlatformPromo()}
                        disabled={promoCreating || promoUploading}
                        className="w-full py-3 rounded-xl adm-bg-solid text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50 transition-colors"
                    >
                        {promoCreating || promoUploading ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                {promoUploading ? 'Subiendo…' : 'Creando…'}
                            </>
                        ) : (
                            <>
                                <Plus className="w-4 h-4" />
                                Crear campaña gratuita (sin cargo)
                            </>
                        )}
                    </button>
                </div>
            </div>

            {/* ── STATS ────────────────────────────────────────────────────────── */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-6">
                {[
                    { icon: Clock,        label: 'Pendientes',     val: pending.length,                  box: 'bg-amber-50',  iconC: 'text-amber-500',  valC: 'text-amber-700',  sub: 'text-amber-600' },
                    { icon: Eye,          label: 'Impresiones',    val: totalImpressions.toLocaleString(), box: 'bg-blue-50',   iconC: 'text-blue-500',   valC: 'text-blue-700',   sub: 'text-blue-600' },
                    { icon: MousePointer, label: 'Clicks',         val: totalClicks.toLocaleString(),    box: 'bg-green-50',  iconC: 'text-green-500',  valC: 'text-green-700',  sub: 'text-green-600' },
                    { icon: Heart,        label: 'Reacciones',     val: totalReactions.toLocaleString(),   box: 'adm-bg-soft', iconC: 'adm-icon',       valC: 'adm-text-ink',   sub: 'adm-text' },
                    { icon: MessageCircle, label: 'Comentarios',   val: totalComments.toLocaleString(),  box: 'bg-cyan-50',   iconC: 'text-cyan-500',   valC: 'text-cyan-700',   sub: 'text-cyan-600' },
                    { icon: Wallet,       label: 'Presupuesto',    val: `$${totalBudget.toFixed(0)}`,     box: 'adm-bg-softer', iconC: 'adm-icon',      valC: 'adm-text-ink',   sub: 'adm-text' },
                    { icon: TrendingUp,   label: 'Gastado',        val: `$${totalSpent.toFixed(0)}`,       box: 'bg-red-50',    iconC: 'text-red-500',    valC: 'text-red-700',    sub: 'text-red-600' },
                ].map(({ icon: Icon, label, val, box, iconC, valC, sub }) => (
                    <div key={label} className={`${box} rounded-xl p-3 text-center`}>
                        <Icon className={`w-4 h-4 ${iconC} mx-auto mb-1`} />
                        <div className={`text-lg font-black ${valC}`}>{val}</div>
                        <div className={`text-[9px] ${sub} font-bold uppercase`}>{label}</div>
                    </div>
                ))}
            </div>

            {/* ── TABS ─────────────────────────────────────────────────────────── */}
            <div className="flex gap-2 mb-4">
                <button onClick={() => setActiveTab('pending')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'pending'
                        ? 'bg-amber-500 text-white shadow'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    <Clock className="w-3.5 h-3.5" /> Pendientes
                    {pending.length > 0 && <span className="bg-white/30 text-white rounded-full px-1.5 py-0.5 text-[10px] font-black">{pending.length}</span>}
                </button>
                <button onClick={() => setActiveTab('all')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${activeTab === 'all'
                        ? 'bg-green-600 text-white shadow'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                    <CheckCircle className="w-3.5 h-3.5" /> Campañas activas
                    {allActive.length > 0 && <span className="bg-white/30 text-white rounded-full px-1.5 py-0.5 text-[10px] font-black">{allActive.length}</span>}
                </button>
            </div>

            {/* ── CAMPAIGN LIST ─────────────────────────────────────────────── */}
            {loading ? (
                <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin text-gray-400" /></div>
            ) : displayed.length === 0 ? (
                <div className="text-center py-16 text-gray-400">
                    <Megaphone className="w-10 h-10 mx-auto mb-3 opacity-40" />
                    <p className="text-sm">{activeTab === 'pending' ? 'No hay campañas pendientes ✅' : 'No hay campañas activas'}</p>
                </div>
            ) : (
                <div className="space-y-4">
                    {displayed.map(c => (
                        <div key={c.id} className="bg-white border border-gray-200 rounded-2xl overflow-hidden hover:shadow-md transition-all">
                            <div className="flex items-start gap-4 p-4">
                                {/* Imagen */}
                                <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                                    <img src={c.content_url} alt={c.title} className="w-full h-full object-cover" />
                                </div>

                                {/* Info */}
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-start justify-between gap-2 mb-1">
                                        <div>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="text-sm font-bold text-gray-900">{c.title}</h3>
                                                {c.is_platform_promo ? (
                                                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full adm-bg-soft adm-text-ink adm-border-light border">
                                                        Gratis · Admin
                                                    </span>
                                                ) : null}
                                                {c.promotion_subject && c.promotion_subject !== 'creative' ? (
                                                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 border border-pink-100">
                                                        {PROMOTION_SUBJECT_OPTIONS.find((o) => o.id === c.promotion_subject)?.label.split('(')[0].trim() ||
                                                            c.promotion_subject}
                                                    </span>
                                                ) : null}
                                            </div>
                                            <p className="text-xs text-gray-500 mt-0.5">Por: <strong>{c.advertiser_name}</strong></p>
                                            {c.caption && <p className="text-xs text-gray-400 mt-1 italic line-clamp-2">"{c.caption}"</p>}
                                        </div>
                                        <div className="flex items-center gap-1 flex-shrink-0 flex-wrap justify-end">
                                            {OBJ_LABELS[c.objective] && (
                                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-blue-50 text-blue-700">
                                                    {OBJ_LABELS[c.objective]}
                                                </span>
                                            )}
                                            {c.show_in_feed && <Globe className="w-3.5 h-3.5 text-blue-400" />}
                                            {c.show_in_live_sidebar && <Radio className="w-3.5 h-3.5 text-red-400" />}
                                        </div>
                                    </div>

                                    {/* Métricas inline */}
                                    <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 mt-2 bg-gray-50 rounded-xl p-2">
                                        {[
                                            { label: 'Impresiones', val: (c.impressions || 0).toLocaleString(), icon: Eye },
                                            { label: 'Clicks', val: (c.clicks || 0).toLocaleString(), icon: MousePointer },
                                            { label: 'Reacciones', val: (c.reaction_count ?? 0).toLocaleString(), icon: Heart },
                                            { label: 'Comentarios', val: (c.comment_count ?? 0).toLocaleString(), icon: MessageCircle },
                                            { label: 'CTR', val: `${ctr(c)}%`, icon: BarChart2 },
                                            { label: 'Presupuesto', val: `$${c.budget_mxn?.toFixed(0) ?? 0}`, icon: DollarSign },
                                            { label: 'Gastado', val: `$${(c.budget_spent ?? 0).toFixed(0)}`, icon: TrendingUp },
                                        ].map(({ label, val, icon: Icon }) => {
                                            const primary =
                                                (c.objective === 'impressions' && label === 'Impresiones') ||
                                                (c.objective === 'clicks' && label === 'Clicks') ||
                                                (c.objective === 'profile_traffic' && label === 'Clicks') ||
                                                (c.objective === 'messages' && label === 'Comentarios') ||
                                                (c.objective === 'reactions' && label === 'Reacciones');
                                            return (
                                                <div key={label} className={`text-center ${primary ? 'ring-1 ring-[var(--admin-p-border)] bg-white rounded-lg py-0.5' : ''}`}>
                                                    <Icon className="w-3 h-3 text-gray-400 mx-auto" />
                                                    <div className="text-xs font-bold text-gray-700">{val}</div>
                                                    <div className="text-[9px] text-gray-400">{label}</div>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Barra de presupuesto */}
                                    {c.budget_mxn > 0 && (
                                        <div className="mt-2">
                                            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div className="h-full rounded-full transition-all"
                                                    style={{ width: `${pct(c)}%`, background: pct(c) > 80 ? '#f44336' : pct(c) > 50 ? '#ff9800' : '#4caf50' }} />
                                            </div>
                                            <p className="text-[9px] text-gray-400 mt-0.5">{pct(c).toFixed(0)}% del presupuesto usado · Modelo: {c.billing_model === 'fixed' ? 'Fijo' : 'Por impresión'}</p>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Botones de acción */}
                            <div className="border-t border-gray-100 px-4 py-3 bg-gray-50 flex items-center gap-2 flex-wrap">
                                {activeTab === 'pending' ? (
                                    <>
                                        <button onClick={() => handleApprove(c.id)}
                                            disabled={actionLoading === c.id + '-approve'}
                                            className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            {actionLoading === c.id + '-approve' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle className="w-3.5 h-3.5" />}
                                            Aprobar
                                        </button>
                                        <button onClick={() => setNoteModal({ id: c.id, title: c.title })}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            <AlertTriangle className="w-3.5 h-3.5" /> Pedir revisión
                                        </button>
                                        <button onClick={() => handleReject(c.id)}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            {actionLoading === c.id + '-reject' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                            Rechazar
                                        </button>
                                    </>
                                ) : (
                                    <>
                                        <span className="text-[10px] text-green-600 font-bold flex items-center gap-1">
                                            <CheckCircle className="w-3 h-3" /> Activa
                                        </span>
                                        <button onClick={() => handleFinalize(c.id)}
                                            disabled={actionLoading === c.id + '-finalize'}
                                            className="flex items-center gap-1.5 bg-gray-700 hover:bg-gray-800 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors ml-auto">
                                            {actionLoading === c.id + '-finalize' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Power className="w-3.5 h-3.5" />}
                                            Finalizar campaña
                                        </button>
                                        <button onClick={() => handleReject(c.id, 'Cancelada por el administrador.')}
                                            disabled={!!actionLoading}
                                            className="flex items-center gap-1.5 bg-red-600 hover:bg-red-700 text-white text-xs font-bold px-4 py-2 rounded-xl disabled:opacity-50 transition-colors">
                                            <XCircle className="w-3.5 h-3.5" /> Cancelar
                                        </button>
                                    </>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* ── MODAL NOTAS ─────────────────────────────────────────────────── */}
            {noteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
                        <h3 className="text-base font-bold text-gray-900 mb-1">Pedir revisión</h3>
                        <p className="text-xs text-gray-500 mb-4">Campaña: <strong>{noteModal.title}</strong></p>
                        <textarea
                            value={noteText} onChange={e => setNoteText(e.target.value)} rows={4}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-amber-500 outline-none resize-none mb-4"
                            placeholder="Explica al anunciante qué debe cambiar..." />
                        <div className="flex gap-2">
                            <button onClick={() => { setNoteModal(null); setNoteText(''); }}
                                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-bold rounded-xl transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleNeedsRevision} disabled={!noteText.trim() || !!actionLoading}
                                className="flex-1 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold rounded-xl transition-colors disabled:opacity-50">
                                Enviar nota
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
