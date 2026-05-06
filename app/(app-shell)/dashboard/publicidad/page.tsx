'use client';

import type { PromotionSubject } from '@/lib/ads/promotionSubjects';
import { PROMOTION_SUBJECT_OPTIONS } from '@/lib/ads/promotionSubjects';
import { useState, useEffect, useRef, useCallback } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
    Megaphone, Rocket, Zap, Star, CheckCircle, ArrowRight, Plus,
    ImagePlus, Trash2, Eye, MousePointer, BarChart2, Power, TrendingUp,
    ExternalLink, Clock, X, Upload, Loader2, AlertTriangle, MessageCircle,
    User, ShoppingCart, Heart, Target, DollarSign, Wallet, BadgeCheck,
    SlidersHorizontal, Globe, Radio,
} from 'lucide-react';

interface Campaign {
    id: string;
    type: string;
    title: string;
    subtitle?: string;
    caption?: string;
    content_url: string;
    target_url?: string;
    cta_text?: string;
    duration_secs: number;
    frequency_mins: number;
    advertiser_name?: string;
    priority: number;
    objective: string;
    is_active: boolean;
    approval_status: string;
    admin_note?: string;
    budget_mxn: number;
    budget_spent: number;
    billing_model: string;
    impressions: number;
    clicks: number;
    /** Me gusta en la tarjeta del muro (objetivo “Más reacciones”) */
    reaction_count?: number;
    /** Comentarios en la tarjeta del muro (objetivo “Más mensajes”) */
    comment_count?: number;
    show_in_feed: boolean;
    show_in_live_sidebar: boolean;
    created_at: string;
    promotion_subject?: string | null;
    promotion_ref?: string | null;
}

interface AdsConfig {
    auto_approve: boolean;
    billing_model: string;
    cpi: number;
}

const OBJECTIVES = [
    { id: 'impressions', label: 'Más visibilidad', icon: Eye, color: '#2196f3' },
    { id: 'clicks', label: 'Más clicks', icon: MousePointer, color: '#ff9800' },
    { id: 'profile_traffic', label: 'Tráfico a mi perfil', icon: User, color: '#9c27b0' },
    { id: 'messages', label: 'Más mensajes', icon: MessageCircle, color: '#00bcd4' },
    { id: 'reactions', label: 'Más reacciones', icon: Heart, color: '#e91e63' },
];

/** Evita que respuestas HTML (502, 404, login) rompan con SyntaxError al hacer .json() */
async function parseResponseJson(res: Response): Promise<unknown> {
    const text = await res.text();
    if (!text.trim()) return {};
    try {
        return JSON.parse(text);
    } catch {
        const hint = res.status === 404 ? ' La ruta API no existe en este entorno.' : '';
        throw new Error(`Respuesta inválida del servidor (${res.status}), no JSON.${hint}`);
    }
}

/** Texto breve que enlaza el objetivo elegido con lo que verás en el reporte */
function objectiveReportHint(objective: string, c: Campaign): string {
    const imp = (c.impressions ?? 0).toLocaleString();
    const clk = (c.clicks ?? 0).toLocaleString();
    const rx = (c.reaction_count ?? 0).toLocaleString();
    const cm = (c.comment_count ?? 0).toLocaleString();
    switch (objective) {
        case 'impressions':
            return `Tu KPI principal: ${imp} impresiones en pantalla.`;
        case 'clicks':
            return `Tu KPI principal: ${clk} clics registrados en el anuncio.`;
        case 'profile_traffic':
            return `Tu KPI principal: ${clk} clics al enlace (tráfico hacia tu destino).`;
        case 'messages':
            return `Tu KPI principal: ${cm} comentarios en la tarjeta del muro.`;
        case 'reactions':
            return `Tu KPI principal: ${rx} reacciones (corazón) en el muro.`;
        default:
            return '';
    }
}

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string }> = {
    pending:        { label: '⏳ Pendiente de revisión', color: '#ff9800', bg: '#fff3e0' },
    approved:       { label: '✅ Aprobada',              color: '#4caf50', bg: '#e8f5e9' },
    rejected:       { label: '❌ Rechazada',              color: '#f44336', bg: '#ffebee' },
    needs_revision: { label: '⚠️ Necesita revisión',    color: '#ff9800', bg: '#fff8e1' },
};

export default function PublicidadPage() {
    const [view, setView]               = useState<'manage' | 'create'>('manage');
    const [campaigns, setCampaigns]     = useState<Campaign[]>([]);
    const [config, setConfig]           = useState<AdsConfig>({ auto_approve: false, billing_model: 'fixed', cpi: 0.05 });
    const [loading, setLoading]         = useState(true);
    const [balance, setBalance]         = useState<number | null>(null);
    const [selectedCampaign, setSelectedCampaign] = useState<Campaign | null>(null);

    // Create form
    const [caption, setCaption]             = useState('');
    const [title, setTitle]                 = useState('');
    const [subtitle, setSubtitle]           = useState('');
    const [targetUrl, setTargetUrl]         = useState('');
    const [ctaText, setCtaText]             = useState('Ver más');
    const [durationSecs, setDurationSecs]   = useState(10);
    const [frequencyMins, setFrequencyMins] = useState(5);
    const [advertiserName, setAdvertiserName] = useState('');
    const [priority, setPriority]           = useState(1);
    const [objective, setObjective]         = useState('impressions');
    const [budgetMxn, setBudgetMxn]         = useState(200);
    const [showInFeed, setShowInFeed]       = useState(true);
    const [showInSidebar, setShowInSidebar] = useState(true);
    const [imageFile, setImageFile]         = useState<File | null>(null);
    const [imagePreview, setImagePreview]   = useState('');
    const [uploading, setUploading]         = useState(false);
    const [creating, setCreating]           = useState(false);
    const [error, setError]                 = useState('');
    const [success, setSuccess]             = useState('');
    const [promotionSubject, setPromotionSubject] = useState<PromotionSubject>('creative');
    const [promotionRef, setPromotionRef]   = useState('');

    const fileInputRef = useRef<HTMLInputElement>(null);
    const imagePreviewBlobUrlRef = useRef<string | null>(null);
    const imagePickGenRef = useRef(0);

    const clearImageSelection = useCallback(() => {
        if (imagePreviewBlobUrlRef.current) {
            URL.revokeObjectURL(imagePreviewBlobUrlRef.current);
            imagePreviewBlobUrlRef.current = null;
        }
        setImageFile(null);
        setImagePreview('');
        if (fileInputRef.current) fileInputRef.current.value = '';
    }, []);

    const getToken = async () => {
        const { data } = await supabase.auth.getSession();
        return data.session?.access_token || '';
    };

    const loadData = useCallback(async () => {
        setError('');
        try {
            const token = await getToken();
            const [campsRes, balRes] = await Promise.all([
                fetch('/api/ads/manage', { headers: { authorization: `Bearer ${token}` } }),
                fetch('/api/bridge/wallet/balance', { headers: { authorization: `Bearer ${token}` } }).catch(() => null),
            ]);
            const campsData = (await parseResponseJson(campsRes)) as { campaigns?: Campaign[]; config?: AdsConfig; error?: string };
            if (!campsRes.ok) throw new Error(campsData.error || 'No se pudieron cargar las campañas');
            setCampaigns(campsData.campaigns || []);
            setConfig(campsData.config ?? { auto_approve: false, billing_model: 'fixed', cpi: 0.05 });

            // Balance es opcional — si PocketCash no responde, simplemente no se muestra
            if (balRes && balRes.ok) {
                const balData = (await parseResponseJson(balRes)) as { balance?: number };
                setBalance(balData.balance ?? null);
            } else {
                setBalance(null);
            }
            setError('');
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Error al cargar la página de publicidad');
        }
        setLoading(false);
    }, []);

    useEffect(() => { loadData(); }, [loadData]);

    useEffect(() => {
        return () => {
            if (imagePreviewBlobUrlRef.current) {
                URL.revokeObjectURL(imagePreviewBlobUrlRef.current);
                imagePreviewBlobUrlRef.current = null;
            }
        };
    }, []);

    const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const input = e.target;
        if (!file) return;

        const mime = (file.type || '').toLowerCase();
        const looksImage =
            mime.startsWith('image/') ||
            /\.(jpe?g|jfif|pjpeg|png|gif|webp|bmp|svg|avif)$/i.test(file.name);
        if (!looksImage) {
            setError('Solo imágenes (JPG, PNG, WebP, GIF…)');
            input.value = '';
            return;
        }
        if (mime === 'image/heic' || mime === 'image/heif' || /\.(heic|heif)$/i.test(file.name)) {
            setError('HEIC/HEIF no se previsualiza aquí. Usa JPG o PNG.');
            input.value = '';
            return;
        }
        if (mime === 'image/tiff' || /\.(tif|tiff)$/i.test(file.name)) {
            setError('TIFF no se muestra en la vista previa del navegador. Exporta como JPG o PNG.');
            input.value = '';
            return;
        }
        if (file.size > 10 * 1024 * 1024) {
            setError('Máximo 10MB');
            input.value = '';
            return;
        }

        setError('');
        imagePickGenRef.current += 1;
        const gen = imagePickGenRef.current;
        const objectUrl = URL.createObjectURL(file);
        const probe = new window.Image();
        probe.onload = () => {
            if (gen !== imagePickGenRef.current) {
                URL.revokeObjectURL(objectUrl);
                return;
            }
            if (imagePreviewBlobUrlRef.current) {
                URL.revokeObjectURL(imagePreviewBlobUrlRef.current);
            }
            imagePreviewBlobUrlRef.current = objectUrl;
            setImageFile(file);
            setImagePreview(objectUrl);
        };
        probe.onerror = () => {
            URL.revokeObjectURL(objectUrl);
            if (gen !== imagePickGenRef.current) return;
            setError(
                'El navegador no puede mostrar esta imagen (p. ej. JPG en modo CMYK, archivo dañado o formato poco habitual). ' +
                    'Exporta como JPG o PNG en color RGB desde tu editor o app de fotos.'
            );
            input.value = '';
        };
        probe.src = objectUrl;
    };

    const uploadImage = async (): Promise<string> => {
        if (!imageFile) throw new Error('Selecciona una imagen');
        setUploading(true);
        try {
            const token = await getToken();
            const formData = new FormData();
            formData.append('file', imageFile);
            formData.append('folder', 'live-ads');
            const res = await fetch('/api/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: formData,
            });
            const data = (await parseResponseJson(res)) as { error?: string; url?: string };
            if (!res.ok) throw new Error(data.error || 'Error al subir imagen');
            if (!data.url) throw new Error('La subida no devolvió URL de imagen');
            return data.url;
        } finally {
            setUploading(false);
        }
    };

    const handleCreate = async () => {
        if (promotionSubject === 'creative') {
            if (!title.trim()) {
                setError('Título requerido');
                return;
            }
            if (!imageFile) {
                setError('Imagen requerida para anuncio creativo');
                return;
            }
        } else if (!promotionRef.trim()) {
            setError('Pega el enlace o UUID de lo que quieres promocionar.');
            return;
        }
        if (budgetMxn < 50) {
            setError('Presupuesto mínimo: $50 MXN');
            return;
        }
        setCreating(true);
        setError('');
        try {
            let contentUrl: string | undefined;
            if (promotionSubject === 'creative') {
                contentUrl = await uploadImage();
            }
            const token = await getToken();
            const res = await fetch('/api/ads/manage', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
                body: JSON.stringify({
                    action: 'create',
                    promotion_subject: promotionSubject,
                    promotion_ref: promotionSubject === 'creative' ? null : promotionRef.trim(),
                    title: title.trim() || undefined,
                    subtitle, caption,
                    ...(promotionSubject === 'creative' && contentUrl ? { content_url: contentUrl } : {}),
                    target_url: targetUrl || null,
                    cta_text: ctaText,
                    duration_secs: durationSecs,
                    frequency_mins: frequencyMins,
                    advertiser_name: advertiserName || null,
                    priority,
                    objective,
                    budget_mxn: budgetMxn,
                    show_in_feed: showInFeed,
                    show_in_live_sidebar: showInSidebar,
                }),
            });
            const data = (await parseResponseJson(res)) as { error?: string; auto_approved?: boolean };
            if (!res.ok) throw new Error(data.error || 'Error al crear campaña');
            setSuccess(data.auto_approved ? '✅ ¡Campaña creada y aprobada automáticamente!' : '✅ ¡Campaña enviada! Esperando revisión del administrador.');
            setTitle(''); setSubtitle(''); setCaption(''); setTargetUrl('');
            setCtaText('Ver más'); setAdvertiserName('');
            setDurationSecs(10); setFrequencyMins(5); setPriority(1); setObjective('impressions');
            setShowInFeed(true); setShowInSidebar(true);
            setPromotionSubject('creative');
            setPromotionRef('');
            clearImageSelection();
            setBudgetMxn(200);
            setView('manage');
            loadData();
            setTimeout(() => setSuccess(''), 5000);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setCreating(false);
        }
    };

    const toggleCampaign = async (id: string, active: boolean) => {
        const token = await getToken();
        await fetch('/api/ads/manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'toggle', id, is_active: !active }),
        });
        loadData();
    };

    const deleteCampaign = async (id: string) => {
        if (!confirm('¿Eliminar esta campaña?')) return;
        const token = await getToken();
        await fetch('/api/ads/manage', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${token}` },
            body: JSON.stringify({ action: 'delete', id }),
        });
        loadData();
    };

    const ctr = (c: Campaign) => c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(1) : '0.0';
    const budgetPct = (c: Campaign) => c.budget_mxn > 0 ? Math.min(100, ((c.budget_spent ?? 0) / c.budget_mxn) * 100) : 0;
    const suggestedBudget = Math.max(200, frequencyMins <= 2 ? 500 : frequencyMins <= 5 ? 300 : 150);

    return (
        <div className="p-6 max-w-5xl">
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div>
                    <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                        <Megaphone className="w-6 h-6 text-pink-500" /> Publicidad
                    </h1>
                    <p className="text-sm text-gray-500 mt-1">
                        Crea anuncios que aparecen en el Muro Global y en los lives
                        {config.billing_model === 'per_impression'
                            ? ` · Modelo: pago por impresión ($${config.cpi} MXN c/u)`
                            : ' · Modelo: presupuesto fijo'}
                    </p>
                </div>
                <div className="flex gap-2">
                    {(['manage', 'create'] as const).map(v => (
                        <button key={v} onClick={() => { setView(v); setError(''); }}
                            className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${view === v
                                ? 'bg-pink-600 text-white shadow-lg shadow-pink-600/20'
                                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}>
                            {v === 'manage' ? 'Mis Campañas' : '+ Crear Anuncio'}
                        </button>
                    ))}
                </div>
            </div>

            {success && <div className="bg-green-50 border border-green-200 text-green-700 text-sm font-medium px-4 py-3 rounded-xl mb-4">{success}</div>}
            {error && <div className="bg-red-50 border border-red-200 text-red-700 text-sm font-medium px-4 py-3 rounded-xl mb-4">{error}</div>}

            {/* ── MANAGE VIEW ──────────────────────────────────────────────────────── */}
            {view === 'manage' && (
                <div className="space-y-4">
                    {loading ? (
                        <div className="flex items-center justify-center py-20 text-gray-400">
                            <Loader2 className="w-6 h-6 animate-spin mr-2" /> Cargando...
                        </div>
                    ) : campaigns.length === 0 ? (
                        <div className="text-center py-20">
                            <div className="w-16 h-16 bg-pink-100 rounded-2xl flex items-center justify-center mx-auto mb-4">
                                <Megaphone className="w-8 h-8 text-pink-500" />
                            </div>
                            <h3 className="text-lg font-bold text-gray-900 mb-2">No tienes campañas</h3>
                            <p className="text-sm text-gray-500 mb-4">Crea tu primer anuncio para llegar a más viewers</p>
                            <button onClick={() => setView('create')}
                                className="bg-pink-600 hover:bg-pink-700 text-white text-sm font-bold px-6 py-3 rounded-xl transition-colors">
                                <Plus className="w-4 h-4 inline mr-1" /> Crear campaña
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Stats header */}
                            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                                {([
                                    { icon: Eye, label: 'Impresiones', val: campaigns.reduce((s, c) => s + (c.impressions || 0), 0), box: 'bg-blue-50', iconC: 'text-blue-500', valC: 'text-blue-700', sub: 'text-blue-500' },
                                    { icon: MousePointer, label: 'Clicks', val: campaigns.reduce((s, c) => s + (c.clicks || 0), 0), box: 'bg-green-50', iconC: 'text-green-500', valC: 'text-green-700', sub: 'text-green-500' },
                                    { icon: Heart, label: 'Reacciones', val: campaigns.reduce((s, c) => s + (c.reaction_count || 0), 0), box: 'bg-pink-50', iconC: 'text-pink-500', valC: 'text-pink-700', sub: 'text-pink-500' },
                                    { icon: MessageCircle, label: 'Comentarios', val: campaigns.reduce((s, c) => s + (c.comment_count || 0), 0), box: 'bg-cyan-50', iconC: 'text-cyan-500', valC: 'text-cyan-700', sub: 'text-cyan-500' },
                                    { icon: DollarSign, label: 'Presupuesto total', val: `$${campaigns.reduce((s, c) => s + (c.budget_mxn || 0), 0).toLocaleString()}`, box: 'bg-purple-50', iconC: 'text-purple-500', valC: 'text-purple-700', sub: 'text-purple-500' },
                                    { icon: TrendingUp, label: 'Gastado', val: `$${campaigns.reduce((s, c) => s + (c.budget_spent || 0), 0).toLocaleString()}`, box: 'bg-orange-50', iconC: 'text-orange-500', valC: 'text-orange-700', sub: 'text-orange-500' },
                                ] as const).map(({ icon: Icon, label, val, box, iconC, valC, sub }) => (
                                    <div key={label} className={`${box} rounded-xl p-4 text-center`}>
                                        <Icon className={`w-5 h-5 ${iconC} mx-auto mb-1`} />
                                        <div className={`text-xl font-black ${valC}`}>{typeof val === 'number' ? val.toLocaleString() : val}</div>
                                        <div className={`text-[10px] ${sub} font-bold uppercase`}>{label}</div>
                                    </div>
                                ))}
                            </div>

                            {/* Campaign cards */}
                            {campaigns.map(c => {
                                const st = STATUS_CONFIG[c.approval_status] ?? STATUS_CONFIG.pending;
                                const obj = OBJECTIVES.find(o => o.id === c.objective);
                                const pct = budgetPct(c);
                                return (
                                    <div key={c.id} className={`bg-white border rounded-2xl overflow-hidden transition-all hover:shadow-md ${c.is_active ? 'border-green-200' : 'border-gray-200'}`}>
                                        {/* Nota de admin si necesita revisión */}
                                        {c.approval_status === 'needs_revision' && c.admin_note && (
                                            <div className="bg-amber-50 border-b border-amber-200 px-4 py-2 flex items-start gap-2">
                                                <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 flex-shrink-0" />
                                                <p className="text-xs text-amber-800"><strong>Nota del administrador:</strong> {c.admin_note}</p>
                                            </div>
                                        )}
                                        <div className="flex items-start gap-4 p-4">
                                            <div className="w-20 h-20 rounded-xl overflow-hidden bg-gray-100 flex-shrink-0">
                                                <img src={c.content_url} alt={c.title} className="w-full h-full object-cover" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                                    <h3 className="text-sm font-bold text-gray-900 truncate">{c.title}</h3>
                                                    <span className="text-[9px] font-bold px-2 py-0.5 rounded-full" style={{ background: st.bg, color: st.color }}>
                                                        {st.label}
                                                    </span>
                                                    {obj && (
                                                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 flex items-center gap-1">
                                                            <obj.icon className="w-2.5 h-2.5" /> {obj.label}
                                                        </span>
                                                    )}
                                                    {c.promotion_subject && c.promotion_subject !== 'creative' ? (
                                                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-pink-50 text-pink-700 border border-pink-100">
                                                            {PROMOTION_SUBJECT_OPTIONS.find((o) => o.id === c.promotion_subject)?.label.split('(')[0].trim() ||
                                                                c.promotion_subject}
                                                        </span>
                                                    ) : null}
                                                </div>
                                                {c.caption && <p className="text-xs text-gray-500 mb-2 line-clamp-1">{c.caption}</p>}

                                                {/* Métricas */}
                                                <div className="flex items-center gap-4 mt-1 text-[10px] text-gray-400 flex-wrap">
                                                    <span className="flex items-center gap-1"><Eye className="w-3 h-3" /> {(c.impressions || 0).toLocaleString()} imp.</span>
                                                    <span className="flex items-center gap-1"><MousePointer className="w-3 h-3" /> {(c.clicks || 0).toLocaleString()} clicks</span>
                                                    <span className="flex items-center gap-1"><Heart className="w-3 h-3 text-pink-400" /> {(c.reaction_count ?? 0).toLocaleString()} ❤️</span>
                                                    <span className="flex items-center gap-1"><MessageCircle className="w-3 h-3 text-cyan-500" /> {(c.comment_count ?? 0).toLocaleString()} msj.</span>
                                                    <span className="flex items-center gap-1"><BarChart2 className="w-3 h-3" /> {ctr(c)}% CTR</span>
                                                    {c.show_in_feed && <span className="flex items-center gap-1"><Globe className="w-3 h-3 text-blue-400" /> Muro</span>}
                                                    {c.show_in_live_sidebar && <span className="flex items-center gap-1"><Radio className="w-3 h-3 text-red-400" /> Live</span>}
                                                </div>
                                                <p className="text-[10px] text-pink-600/90 font-medium mt-1.5">{objectiveReportHint(c.objective, c)}</p>

                                                {/* Presupuesto */}
                                                {c.budget_mxn > 0 && (
                                                    <div className="mt-2">
                                                        <div className="flex items-center justify-between text-[10px] text-gray-500 mb-1">
                                                            <span className="flex items-center gap-1"><Wallet className="w-3 h-3" /> Presupuesto</span>
                                                            <span className="font-bold">${(c.budget_spent ?? 0).toFixed(2)} / ${c.budget_mxn.toFixed(2)} MXN</span>
                                                        </div>
                                                        <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
                                                            <div
                                                                className="h-full rounded-full transition-all"
                                                                style={{
                                                                    width: `${pct}%`,
                                                                    background: pct > 80 ? '#f44336' : pct > 50 ? '#ff9800' : '#4caf50',
                                                                }}
                                                            />
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-2 flex-shrink-0">
                                                {c.approval_status === 'approved' && (
                                                    <button onClick={() => toggleCampaign(c.id, c.is_active)}
                                                        className={`p-2 rounded-lg transition-colors ${c.is_active ? 'bg-green-100 text-green-600 hover:bg-green-200' : 'bg-gray-100 text-gray-400 hover:bg-gray-200'}`}>
                                                        <Power className="w-4 h-4" />
                                                    </button>
                                                )}
                                                {c.target_url && (
                                                    <a href={c.target_url} target="_blank" rel="noopener noreferrer" className="p-2 rounded-lg bg-blue-100 text-blue-600 hover:bg-blue-200">
                                                        <ExternalLink className="w-4 h-4" />
                                                    </a>
                                                )}
                                                <button onClick={() => deleteCampaign(c.id)} className="p-2 rounded-lg bg-red-100 text-red-600 hover:bg-red-200">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>

                                        {/* Reporte expandible */}
                                        <div className="border-t border-gray-100 px-4 py-3 bg-gray-50">
                                            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
                                                {[
                                                    { label: 'Impresiones', val: (c.impressions || 0).toLocaleString(), icon: Eye },
                                                    { label: 'Clicks', val: (c.clicks || 0).toLocaleString(), icon: MousePointer },
                                                    { label: 'Reacciones', val: (c.reaction_count ?? 0).toLocaleString(), icon: Heart },
                                                    { label: 'Comentarios', val: (c.comment_count ?? 0).toLocaleString(), icon: MessageCircle },
                                                    { label: 'CTR', val: `${ctr(c)}%`, icon: BarChart2 },
                                                    { label: 'Gastado', val: `$${(c.budget_spent ?? 0).toFixed(0)}`, icon: DollarSign },
                                                    { label: 'Restante', val: `$${Math.max(0, (c.budget_mxn || 0) - (c.budget_spent || 0)).toFixed(0)}`, icon: Wallet },
                                                ].map(({ label, val, icon: Icon }) => {
                                                    const primary =
                                                        (c.objective === 'impressions' && label === 'Impresiones') ||
                                                        (c.objective === 'clicks' && label === 'Clicks') ||
                                                        (c.objective === 'profile_traffic' && label === 'Clicks') ||
                                                        (c.objective === 'messages' && label === 'Comentarios') ||
                                                        (c.objective === 'reactions' && label === 'Reacciones');
                                                    return (
                                                        <div
                                                            key={label}
                                                            className={primary ? 'ring-1 ring-pink-300 bg-pink-50/50 rounded-lg py-1' : ''}
                                                        >
                                                            <Icon className="w-3 h-3 text-gray-400 mx-auto mb-0.5" />
                                                            <div className="text-xs font-bold text-gray-700">{val}</div>
                                                            <div className="text-[9px] text-gray-400">{label}</div>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* ── CREATE VIEW ──────────────────────────────────────────────────────── */}
            {view === 'create' && (
                <div className="bg-white border border-gray-200 rounded-2xl p-6 space-y-5">
                    <h2 className="text-lg font-bold text-gray-900">Crear nueva campaña</h2>

                    {/* Saldo PocketCash */}
                    {balance !== null && (
                        <div className="flex items-center gap-3 bg-gradient-to-r from-pink-50 to-purple-50 border border-pink-100 rounded-xl px-4 py-3">
                            <Wallet className="w-5 h-5 text-pink-500" />
                            <div>
                                <p className="text-xs text-gray-500">Tu saldo PocketCash disponible</p>
                                <p className="text-lg font-black text-gray-900">${balance.toFixed(2)} <span className="text-sm font-normal text-gray-500">MXN</span></p>
                            </div>
                        </div>
                    )}

                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-1 block">¿Qué vas a promocionar?</label>
                        <select
                            value={promotionSubject}
                            onChange={(e) => setPromotionSubject(e.target.value as PromotionSubject)}
                            className="mt-1 w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none bg-white"
                        >
                            {PROMOTION_SUBJECT_OPTIONS.map((o) => (
                                <option key={o.id} value={o.id}>
                                    {o.label}
                                </option>
                            ))}
                        </select>
                        <p className="text-[10px] text-gray-500 mt-1">
                            {PROMOTION_SUBJECT_OPTIONS.find((x) => x.id === promotionSubject)?.hint}
                        </p>
                    </div>

                    {promotionSubject !== 'creative' && (
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1 block">Enlace o UUID *</label>
                            <textarea
                                value={promotionRef}
                                onChange={(e) => setPromotionRef(e.target.value)}
                                rows={2}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none resize-none"
                                placeholder="Ej. https://live.gopocket.com.mx/canal/… o solo el UUID"
                            />
                        </div>
                    )}

                    {/* Caption (como un post) */}
                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-1 block">Comentario del anuncio</label>
                        <textarea
                            value={caption} onChange={e => setCaption(e.target.value)} rows={3}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none resize-none"
                            placeholder="Ej: ¡Aprovecha nuestro descuento de temporada! Visítanos y conoce todos nuestros productos..." />
                    </div>

                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-1 block">Nombre visible (opcional)</label>
                        <input
                            value={advertiserName}
                            onChange={e => setAdvertiserName(e.target.value)}
                            className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none"
                            placeholder="Ej: Mi tienda, marca o estudio"
                            maxLength={80}
                        />
                        <p className="text-[10px] text-gray-400 mt-0.5">Así aparecerá en el feed y en la tarjeta del sidebar.</p>
                    </div>

                    {/* Image upload */}
                    <div className={promotionSubject !== 'creative' ? 'opacity-60' : ''}>
                        <label className="text-xs font-bold text-gray-700 mb-2 block">
                            Imagen del anuncio {promotionSubject === 'creative' ? '' : '(solo modo creativo)'}
                        </label>
                        <input
                            ref={fileInputRef}
                            type="file"
                            accept="image/png,image/jpeg,image/jpg,image/pjpeg,image/webp,image/gif,image/bmp,image/avif,.png,.jpg,.jpeg,.jfif,.webp,.gif,.bmp,.avif"
                            className="hidden"
                            onChange={handleImageSelect}
                        />
                        {imagePreview ? (
                            <div className="flex flex-col items-center gap-2">
                                <div className="relative w-64 aspect-square rounded-xl overflow-hidden bg-gray-100 shadow-sm">
                                    <img
                                        key={imagePreview}
                                        src={imagePreview}
                                        alt="Vista previa"
                                        className="w-full h-full object-cover"
                                        onError={() =>
                                            setError(
                                                'No se pudo mostrar la vista previa. Prueba JPG o PNG en RGB (no CMYK).'
                                            )
                                        }
                                    />
                                    <button type="button" onClick={() => clearImageSelection()}
                                        className="absolute top-2 right-2 bg-red-600 text-white rounded-full w-7 h-7 flex items-center justify-center hover:bg-red-700 shadow">
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                <button onClick={() => fileInputRef.current?.click()}
                                    className="text-xs text-pink-600 hover:text-pink-800 font-semibold underline underline-offset-2">
                                    Cambiar imagen
                                </button>
                            </div>
                        ) : (
                            <button onClick={() => fileInputRef.current?.click()}
                                className="w-full h-48 border-2 border-dashed border-gray-300 rounded-xl flex flex-col items-center justify-center gap-2 hover:border-pink-400 hover:bg-pink-50 transition-colors">
                                <ImagePlus className="w-8 h-8 text-gray-400" />
                                <span className="text-sm text-gray-500">Click para subir imagen</span>
                                <span className="text-[10px] text-gray-400">JPG, PNG, WebP · Máximo 10MB · Mejor en formato cuadrado</span>
                            </button>
                        )}
                    </div>

                    {/* Título y subtítulo */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1 block">
                                Título del anuncio {promotionSubject === 'creative' ? '*' : '(opcional si promueves canal, post…)'}
                            </label>
                            <input value={title} onChange={e => setTitle(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" placeholder="Ej: 50% descuento hoy" />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1 block">Subtítulo</label>
                            <input value={subtitle} onChange={e => setSubtitle(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" placeholder="Ej: Válido solo hoy" />
                        </div>
                    </div>

                    {/* URL y CTA */}
                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1 block">URL de destino</label>
                            <input value={targetUrl} onChange={e => setTargetUrl(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" placeholder="https://..." />
                        </div>
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-1 block">Texto del botón</label>
                            <input value={ctaText} onChange={e => setCtaText(e.target.value)}
                                className="w-full border border-gray-200 rounded-xl px-3 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" placeholder="Ver más" />
                        </div>
                    </div>

                    {/* Objetivo */}
                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-2 block flex items-center gap-1">
                            <Target className="w-3.5 h-3.5" /> ¿Qué quieres lograr?
                        </label>
                        <p className="text-[11px] text-gray-500 leading-relaxed -mt-1 mb-2">
                            Lo que elijas aquí define tu <strong className="text-gray-700">meta principal</strong> en el reporte:
                            visibilidad = impresiones; clicks y perfil = clics al enlace; mensajes = comentarios en el anuncio del muro;
                            reacciones = me gusta en esa misma tarjeta.
                        </p>
                        <div className="grid grid-cols-5 gap-2">
                            {OBJECTIVES.map(obj => {
                                const Icon = obj.icon;
                                return (
                                    <button key={obj.id} onClick={() => setObjective(obj.id)}
                                        className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 text-center transition-all text-xs font-medium ${objective === obj.id
                                            ? 'border-transparent text-white shadow-md'
                                            : 'border-gray-200 text-gray-600 hover:border-gray-300 bg-white'}`}
                                        style={objective === obj.id ? { background: obj.color, borderColor: obj.color } : {}}>
                                        <Icon className="w-4 h-4" />
                                        <span className="leading-tight">{obj.label}</span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Presupuesto */}
                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-2 block flex items-center gap-1">
                            <DollarSign className="w-3.5 h-3.5" /> Presupuesto en PocketCash
                            {config.billing_model === 'per_impression' && (
                                <span className="text-gray-400 font-normal ml-1">· ${config.cpi} MXN por impresión</span>
                            )}
                        </label>
                        <div className="flex items-center gap-3">
                            <div className="relative flex-1">
                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">$</span>
                                <input type="number" min={50} value={budgetMxn} onChange={e => setBudgetMxn(parseFloat(e.target.value) || 0)}
                                    className="w-full border border-gray-200 rounded-xl pl-7 pr-12 py-2.5 text-sm focus:ring-2 focus:ring-pink-500 outline-none" />
                                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 text-xs">MXN</span>
                            </div>
                            <button onClick={() => setBudgetMxn(suggestedBudget)}
                                className="text-xs text-pink-600 hover:text-pink-800 font-bold whitespace-nowrap flex items-center gap-1 border border-pink-200 rounded-xl px-3 py-2.5 hover:bg-pink-50 transition-colors">
                                <Star className="w-3 h-3" /> Sugerido: ${suggestedBudget}
                            </button>
                        </div>
                        <p className="text-[10px] text-gray-400 mt-1">
                            {config.billing_model === 'fixed'
                                ? 'El presupuesto se cobra de tu PocketCash al crear la campaña.'
                                : `Estimado de impresiones: ~${Math.floor(budgetMxn / (config.cpi || 0.05)).toLocaleString()} apariciones.`}
                        </p>
                    </div>

                    {/* Ubicaciones */}
                    <div>
                        <label className="text-xs font-bold text-gray-700 mb-2 block flex items-center gap-1">
                            <SlidersHorizontal className="w-3.5 h-3.5" /> ¿Dónde quieres aparecer?
                        </label>
                        <div className="grid grid-cols-2 gap-3">
                            <label className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${showInFeed ? 'border-blue-500 bg-blue-50' : 'border-gray-200'}`}>
                                <input type="checkbox" checked={showInFeed} onChange={e => setShowInFeed(e.target.checked)} className="hidden" />
                                <Globe className={`w-5 h-5 ${showInFeed ? 'text-blue-500' : 'text-gray-400'}`} />
                                <div>
                                    <p className="text-xs font-bold text-gray-800">Muro Global</p>
                                    <p className="text-[10px] text-gray-500">Entre las publicaciones del feed</p>
                                </div>
                                {showInFeed && <CheckCircle className="w-4 h-4 text-blue-500 ml-auto" />}
                            </label>
                            <label className={`flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all ${showInSidebar ? 'border-red-500 bg-red-50' : 'border-gray-200'}`}>
                                <input type="checkbox" checked={showInSidebar} onChange={e => setShowInSidebar(e.target.checked)} className="hidden" />
                                <Radio className={`w-5 h-5 ${showInSidebar ? 'text-red-500' : 'text-gray-400'}`} />
                                <div>
                                    <p className="text-xs font-bold text-gray-800">Panel del Live</p>
                                    <p className="text-[10px] text-gray-500">Sidebar mientras transmiten</p>
                                </div>
                                {showInSidebar && <CheckCircle className="w-4 h-4 text-red-500 ml-auto" />}
                            </label>
                        </div>
                    </div>

                    {/* Vista previa */}
                    {(title || imagePreview) && (
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-2 block flex items-center gap-1">
                                <Eye className="w-3.5 h-3.5" /> Vista previa — así se verá en el feed
                            </label>
                            {/* Phone mockup wrapper */}
                            <div className="flex justify-center">
                                <div className="w-72 bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-lg">
                                    {/* Post header */}
                                    <div className="flex items-center gap-2.5 px-3 py-2.5 border-b border-gray-100">
                                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center flex-shrink-0">
                                            <Megaphone className="w-4 h-4 text-white" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-bold text-gray-900 truncate">{advertiserName || 'Tu negocio'}</p>
                                            <p className="text-[10px] text-gray-400 flex items-center gap-1">
                                                <BadgeCheck className="w-3 h-3 text-pink-500" /> Publicidad patrocinada
                                            </p>
                                        </div>
                                        <span className="text-[9px] text-gray-400 bg-gray-100 px-2 py-0.5 rounded-full">•••</span>
                                    </div>

                                    {/* Imagen primero (como la mayoría de posts con foto) */}
                                    {imagePreview && (
                                        <div className="w-full aspect-square bg-gray-100 overflow-hidden">
                                            <img src={imagePreview} alt="" className="w-full h-full object-cover" />
                                        </div>
                                    )}

                                    {caption && (
                                        <div className="px-3 pt-2 pb-1">
                                            <p className="text-xs text-gray-700 line-clamp-3">{caption}</p>
                                        </div>
                                    )}

                                    {/* Title + CTA */}
                                    <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                                        <div className="flex-1 min-w-0">
                                            {title && <p className="text-xs font-bold text-gray-900 truncate">{title}</p>}
                                            {subtitle && <p className="text-[10px] text-gray-500 truncate">{subtitle}</p>}
                                            {targetUrl && <p className="text-[9px] text-gray-400 truncate">{targetUrl.replace(/^https?:\/\//, '')}</p>}
                                        </div>
                                        <button className="bg-pink-600 text-white text-[10px] font-bold px-3 py-1.5 rounded-lg flex-shrink-0 whitespace-nowrap">
                                            {ctaText || 'Ver más'}
                                        </button>
                                    </div>

                                    {/* Reactions row */}
                                    <div className="flex items-center gap-3 px-3 py-2 border-t border-gray-100">
                                        {[{ icon: Heart, label: 'Me gusta' }, { icon: MessageCircle, label: 'Comentar' }, { icon: ExternalLink, label: 'Compartir' }].map(({ icon: Icon, label }) => (
                                            <button key={label} className="flex items-center gap-1 text-[10px] text-gray-400 hover:text-gray-600 transition-colors">
                                                <Icon className="w-3.5 h-3.5" /> {label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <button onClick={handleCreate} disabled={creating || uploading}
                        className="w-full py-3.5 bg-pink-600 hover:bg-pink-700 text-white font-bold rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2">
                        {creating ? <><Loader2 className="w-4 h-4 animate-spin" /> Creando...</> :
                            uploading ? <><Upload className="w-4 h-4 animate-bounce" /> Subiendo imagen...</> :
                                <><Plus className="w-4 h-4" /> Crear campaña — ${budgetMxn} MXN de PocketCash</>}
                    </button>
                </div>
            )}
        </div>
    );
}
