'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase/client';
import {
    User,
    Save,
    CheckCircle,
    Building2,
    Shield,
    Globe,
    MapPin,
    Briefcase,
    Calendar,
    Link as LinkIcon,
    Check,
    X,
    Loader2,
    Lock,
    Award,
    ImagePlus,
    Sparkles,
    Wallet,
    Tv2,
    Users,
    Zap,
    SplitSquareHorizontal,
    Ban,
    Camera,
} from 'lucide-react';
import {
    evaluateCreatorRequirements,
    canSubmitCreatorApplication,
    isStoredIneImageUrl,
} from '@/lib/creator/applicationRequirements';
import { generateCreatorPDF, CONTRACT_VERSION } from '@/lib/creator/contractTemplate';
import { hasValidRfcShape } from '@/lib/creator/taxRates';
import {
    normalizeNicknameForStorage,
    validateNicknameFormat,
    NICKNAME_CHANGE_COOLDOWN_MS,
} from '@/lib/social/profileValidation';
import {
    normalizeAvatarRingColor,
    AVATAR_RING_SOLID_KEYS,
    AVATAR_RING_BICOLOR_KEYS,
    AVATAR_RING_HEX,
    AVATAR_RING_BICOLOR_GRADIENT,
    AVATAR_RING_LABELS,
} from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { DEFAULT_AVATAR_IMAGE } from '@/lib/social/defaultProfileImages';

type NickAvailUi = 'idle' | 'checking' | 'available' | 'available_own' | 'taken' | 'invalid';

function nicknameCooldownAllowsChange(changedAt: string | null | undefined) {
    if (changedAt == null || String(changedAt).trim() === '') return true;
    const t = new Date(changedAt).getTime();
    if (!Number.isFinite(t)) return true;
    return Date.now() - t >= NICKNAME_CHANGE_COOLDOWN_MS;
}

function nextNicknameChangeLabel(changedAt: string) {
    const t = new Date(changedAt).getTime();
    if (!Number.isFinite(t)) return '';
    const when = new Date(t + NICKNAME_CHANGE_COOLDOWN_MS);
    return when.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

type CpPlaceRow = {
    settlement: string;
    state: string;
    state_abbr: string;
    lat?: string;
    lon?: string;
    suggested_municipality?: string;
};

function defaultCityForMxState(state: string): string {
    const sl = state.toLowerCase();
    if (sl.includes('ciudad de méxico') || sl.includes('distrito federal')) return 'Ciudad de México';
    return '';
}

/** Heurística sobre datos de Zippopotam (no incluye municipio oficial SEPOMEX). */
function guessMunicipioFromSettlement(settlement: string, state: string): string {
    const n = settlement.trim();
    if (!n) return defaultCityForMxState(state) || '';
    const parts = n.split(/\s+/).filter(Boolean);
    const suffixes = new Set([
        'centro', 'sur', 'norte', 'oriente', 'poniente', 'este', 'oeste',
        'iv', 'iii', 'ii', 'i', '1a', '2a', '3a', '4a', '5a', '6a',
    ]);
    if (parts.length >= 2) {
        const last = parts[parts.length - 1]!.toLowerCase().replace(/\.$/, '');
        if (suffixes.has(last) || last.length <= 2) {
            const head = parts.slice(0, -1).join(' ');
            if (head.length >= 2) return head;
        }
    }
    if (parts.length >= 2) {
        const head = parts.slice(0, -1).join(' ');
        if (head.length >= 3) return head;
    }
    const one = parts[0] || '';
    if (one.length >= 4) return one;
    return defaultCityForMxState(state) || state || settlement;
}

/** Opciones de municipio/ciudad: OSM por CP + CDMX; nunca repite nombres de colonia del listado. */
function cityCandidatesFromProfileLookup(places: CpPlaceRow[], municipioSuggestions: string[]): string[] {
    const s = new Set<string>();
    for (const m of municipioSuggestions) {
        if (m) s.add(m);
    }
    for (const p of places) {
        const sm = (p.suggested_municipality || '').trim();
        if (sm) s.add(sm);
        const d = defaultCityForMxState(p.state);
        if (d) s.add(d);
    }
    const settlementLower = new Set(places.map((p) => p.settlement.toLowerCase()).filter(Boolean));
    return [...s]
        .filter((m) => !settlementLower.has(m.toLowerCase()))
        .sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' }));
}

function pickDefaultCityForRow(
    row: CpPlaceRow,
    allPlaces: CpPlaceRow[],
    municipioSuggestions: string[],
): string {
    const candidates = cityCandidatesFromProfileLookup(allPlaces, municipioSuggestions);
    const sm = (row.suggested_municipality || '').trim();
    if (sm && candidates.includes(sm)) return sm;
    const first = municipioSuggestions.find((m) => m && candidates.includes(m));
    if (first) return first;
    if (candidates[0]) return candidates[0];
    const g = guessMunicipioFromSettlement(row.settlement, row.state);
    const settlementLower = new Set(allPlaces.map((p) => p.settlement.toLowerCase()));
    if (g && g.toLowerCase() !== row.settlement.toLowerCase() && !settlementLower.has(g.toLowerCase())) return g;
    return '';
}

export default function PerfilPage() {
    const [user, setUser] = useState<any>(null);
    const [token, setToken] = useState<string | null>(null);
    const [profile, setProfile] = useState<any>({});
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [nickAvail, setNickAvail] = useState<NickAvailUi>('idle');
    const baselineNicknameNorm = useRef('');
    const [taxRates, setTaxRates] = useState<{
        iva_no_rfc: number;
        isr_no_rfc: number;
        iva_with_rfc: number;
        isr_with_rfc: number;
    } | null>(null);
    const [ineUploading, setIneUploading] = useState<'front' | 'back' | null>(null);
    const [creatorSubmitting, setCreatorSubmitting] = useState(false);
    const [contractUploading, setContractUploading] = useState(false);
    const [acceptedContractVersion, setAcceptedContractVersion] = useState(false);
    const [contractDownloadName, setContractDownloadName] = useState('');
    const [ringSaving, setRingSaving] = useState(false);
    const [avatarUploading, setAvatarUploading] = useState(false);
    const [subSaving, setSubSaving] = useState(false);
    const [subSaved, setSubSaved] = useState(false);
    const [subError, setSubError] = useState('');
    // Subscription mode: none | profile_only | canal_only | unified | separate
    type SubMode = 'none' | 'profile_only' | 'canal_only' | 'unified' | 'separate';
    const [subMode, setSubMode] = useState<SubMode>('none');
    // Profile subscription fields
    const [subEnabled, setSubEnabled] = useState(false);
    const [subBenefits, setSubBenefits] = useState('');
    const [subPriceDaily, setSubPriceDaily] = useState<string>('');
    const [subPriceWeekly, setSubPriceWeekly] = useState<string>('');
    const [subPriceMonthly, setSubPriceMonthly] = useState<string>('');
    const [subPriceSixMonths, setSubPriceSixMonths] = useState<string>('');
    // Canal subscription fields
    const [canalBenefits, setCanalBenefits] = useState('');
    const [canalPriceDaily, setCanalPriceDaily] = useState<string>('');
    const [canalPriceWeekly, setCanalPriceWeekly] = useState<string>('');
    const [canalPriceMonthly, setCanalPriceMonthly] = useState<string>('');
    const [canalPriceSixMonths, setCanalPriceSixMonths] = useState<string>('');
    const [postalLookupBusy, setPostalLookupBusy] = useState(false);
    const [postalPlaces, setPostalPlaces] = useState<CpPlaceRow[]>([]);
    const [postalPickIndex, setPostalPickIndex] = useState(0);
    const [postalCityChoice, setPostalCityChoice] = useState('');
    const [postalMunicipioSuggestions, setPostalMunicipioSuggestions] = useState<string[]>([]);

    useEffect(() => {
        const load = async () => {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            const { data: userData } = await supabase.auth.getUser().catch(() => ({ data: null }));
            const validUser = userData?.user || sessionData.session?.user;
            if (!validUser || !token) { setLoading(false); return; }
            setUser(validUser);
            setToken(token);

            try {
                const res = await fetch('/api/profile', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const data = await res.json();
                if (res.ok) {
                    const prof = data.profile || {};
                    if (prof.full_name && !prof.first_name && !prof.last_name) {
                        const parts = prof.full_name.trim().split(' ');
                        prof.first_name = parts[0] || '';
                        prof.last_name = parts.slice(1).join(' ') || '';
                    }
                    setProfile(prof);
                    baselineNicknameNorm.current = normalizeNicknameForStorage(prof.nickname || '');
                    // Inicializar estado independiente de suscripción
                    const mode = prof.subscription_mode || (prof.subscription_enabled ? 'profile_only' : 'none');
                    setSubMode(mode as any);
                    setSubEnabled(Boolean(prof.subscription_enabled));
                    setSubBenefits(prof.subscription_benefits || '');
                    setSubPriceDaily(prof.subscription_price_daily ?? '');
                    setSubPriceWeekly(prof.subscription_price_weekly ?? '');
                    setSubPriceMonthly(prof.subscription_price_monthly ?? '');
                    setSubPriceSixMonths(prof.subscription_price_six_months ?? '');
                    setCanalBenefits(prof.canal_subscription_benefits || '');
                    setCanalPriceDaily(prof.canal_subscription_price_daily ?? '');
                    setCanalPriceWeekly(prof.canal_subscription_price_weekly ?? '');
                    setCanalPriceMonthly(prof.canal_subscription_price_monthly ?? '');
                    setCanalPriceSixMonths(prof.canal_subscription_price_six_months ?? '');
                }
            } catch { }
            setLoading(false);
        };
        load();
    }, []);

    useEffect(() => {
        let c = false;
        fetch('/api/creator/tax-rates')
            .then((r) => r.json())
            .then((d) => {
                if (!c && d?.rates) setTaxRates(d.rates);
            })
            .catch(() => {});
        return () => {
            c = true;
        };
    }, []);

    const handleSave = async () => {
        if (!user) {
            alert('Atención: Tu sesión parece inválida. Por favor recarga la página para continuar.');
            return;
        }
        setSaving(true);
        try {
            const { data: sessionData } = await supabase.auth.getSession();
            const token = sessionData.session?.access_token;
            if (!token) {
                alert('Atención: No hay token de sesión disponible. Por favor recarga la página o vuelve a iniciar sesión.');
                return;
            }

            const canChangeNick = nicknameCooldownAllowsChange(profile.nickname_changed_at);
            const typedNorm = normalizeNicknameForStorage(profile.nickname || '');
            if (canChangeNick && typedNorm !== baselineNicknameNorm.current) {
                if (nickAvail !== 'available' && nickAvail !== 'available_own') {
                    alert('Comprueba que el nuevo apodo esté libre (palomita verde) antes de guardar.');
                    return;
                }
            }

            const res = await fetch('/api/profile', {
                method: 'PUT',
                headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    ...profile,
                    subscription_enabled: subEnabled,
                    subscription_benefits: subBenefits,
                    subscription_price_daily: subPriceDaily,
                    subscription_price_weekly: subPriceWeekly,
                    subscription_price_monthly: subPriceMonthly,
                    subscription_price_six_months: subPriceSixMonths,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'No se pudo guardar el perfil');
                return;
            }
            const profRes = await fetch('/api/profile', { headers: { authorization: `Bearer ${token}` } });
            const profData = await profRes.json().catch(() => ({}));
            if (profRes.ok && profData.profile) {
                const p = profData.profile;
                if (p.full_name && !p.first_name && !p.last_name) {
                    const parts = p.full_name.trim().split(' ');
                    p.first_name = parts[0] || '';
                    p.last_name = parts.slice(1).join(' ') || '';
                }
                setProfile(p);
                baselineNicknameNorm.current = normalizeNicknameForStorage(p.nickname || '');
            }
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (e: any) {
            alert(e?.message || 'No se pudo guardar el perfil');
        } finally {
            setSaving(false);
        }
    };

    const lookupPostalMx = async () => {
        const raw = String(profile.address_postal_code || '').replace(/\D/g, '');
        if (raw.length !== 5) {
            alert('Escribe un código postal de 5 dígitos.');
            return;
        }
        setPostalLookupBusy(true);
        try {
            const res = await fetch(`/api/geo/mx-postal?cp=${encodeURIComponent(raw)}`);
            const j = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(typeof j.error === 'string' ? j.error : 'No se encontró el CP');
                return;
            }
            const placesRaw = Array.isArray(j.places) ? j.places : [];
            if (!placesRaw.length) {
                alert('Sin resultados para ese código.');
                return;
            }
            const municipioSuggestions = Array.isArray(j.municipio_suggestions)
                ? (j.municipio_suggestions as unknown[])
                      .map((x) => String(x ?? '').trim())
                      .filter(Boolean)
                : [];
            setPostalMunicipioSuggestions(municipioSuggestions);

            const rows: CpPlaceRow[] = placesRaw
                .map((p: Record<string, unknown>) => ({
                    settlement: String(p.settlement ?? '').trim(),
                    state: String(p.state ?? '').trim(),
                    state_abbr: String(p.state_abbr ?? '').trim(),
                    lat: String(p.lat ?? '').trim() || undefined,
                    lon: String(p.lon ?? '').trim() || undefined,
                    suggested_municipality: String(p.suggested_municipality ?? '').trim() || undefined,
                }))
                .filter((r) => r.settlement || r.state);
            if (!rows.length) {
                alert('Sin resultados útiles para ese código.');
                return;
            }
            setPostalPlaces(rows);
            setPostalPickIndex(0);
            const city0 = pickDefaultCityForRow(rows[0], rows, municipioSuggestions);
            setPostalCityChoice(city0);
            setProfile((prev: any) => ({
                ...prev,
                address_postal_code: raw,
                address_state: rows[0].state || prev.address_state,
                address_neighborhood: rows[0].settlement || prev.address_neighborhood,
                address_city: city0 || prev.address_city,
            }));
        } finally {
            setPostalLookupBusy(false);
        }
    };

    const updateField = (field: string, value: any) => {
        setProfile((prev: any) => ({ ...prev, [field]: value }));
    };

    const handleSaveRingColor = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const tok = sessionData.session?.access_token;
        if (!tok) {
            alert('No hay sesión. Recarga la página.');
            return;
        }
        setRingSaving(true);
        try {
            const color = normalizeAvatarRingColor(profile.avatar_ring_color);
            const res = await fetch('/api/profile', {
                method: 'PATCH',
                headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' },
                body: JSON.stringify({ avatar_ring_color: color }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert((data as { error?: string }).error || 'No se pudo guardar el color del borde');
                return;
            }
            setProfile((p: any) => ({ ...p, avatar_ring_color: (data as { avatar_ring_color?: string }).avatar_ring_color ?? color }));
            setSaved(true);
            setTimeout(() => setSaved(false), 2500);
        } catch (e: any) {
            alert(e?.message || 'Error al guardar');
        } finally {
            setRingSaving(false);
        }
    };

    const handleSaveSubscription = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const tok = sessionData.session?.access_token || token;
        if (!tok) { alert('No hay sesión. Recarga la página.'); return; }

        // Validación: si el modo necesita canal, debe tener al menos un precio
        const canalModes = ['canal_only', 'unified', 'separate'];
        const profileModes = ['profile_only', 'unified', 'separate'];
        if (canalModes.includes(subMode)) {
            const hasCanalPrice = [canalPriceDaily, canalPriceWeekly, canalPriceMonthly, canalPriceSixMonths].some(p => p !== '' && Number(p) > 0);
            if (!hasCanalPrice) {
                setSubError('Configura al menos un precio para el canal.');
                return;
            }
        }
        if (profileModes.includes(subMode)) {
            const hasProfilePrice = [subPriceDaily, subPriceWeekly, subPriceMonthly, subPriceSixMonths].some(p => p !== '' && Number(p) > 0);
            if (!hasProfilePrice) {
                setSubError('Configura al menos un precio para el perfil.');
                return;
            }
        }

        setSubSaving(true);
        setSubError('');
        try {
            const res = await fetch('/api/profile/subscription-settings', {
                method: 'PATCH',
                headers: { authorization: `Bearer ${tok}`, 'content-type': 'application/json' },
                body: JSON.stringify({
                    subscription_mode: subMode,
                    subscription_enabled: profileModes.includes(subMode),
                    subscription_benefits: subBenefits,
                    subscription_price_daily: subPriceDaily,
                    subscription_price_weekly: subPriceWeekly,
                    subscription_price_monthly: subPriceMonthly,
                    subscription_price_six_months: subPriceSixMonths,
                    canal_subscription_enabled: canalModes.includes(subMode),
                    canal_subscription_benefits: canalBenefits,
                    canal_subscription_price_daily: canalPriceDaily,
                    canal_subscription_price_weekly: canalPriceWeekly,
                    canal_subscription_price_monthly: canalPriceMonthly,
                    canal_subscription_price_six_months: canalPriceSixMonths,
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setSubError(data.error || 'No se pudo guardar');
                return;
            }
            setSubSaved(true);
            await reloadProfile(tok);
            setTimeout(() => setSubSaved(false), 3000);
        } catch (e: any) {
            setSubError(e?.message || 'Error al guardar');
        } finally {
            setSubSaving(false);
        }
    };

    const reloadProfile = async (tok: string) => {
        // Cache buster para evitar ver datos viejos tras guardar
        const profRes = await fetch(`/api/profile?t=${Date.now()}`, { 
            headers: { authorization: `Bearer ${tok}` } 
        });
        const profData = await profRes.json().catch(() => ({}));
        if (profRes.ok && profData.profile) {
            const p = profData.profile;
            if (p.full_name && !p.first_name && !p.last_name) {
                const parts = p.full_name.trim().split(' ');
                p.first_name = parts[0] || '';
                p.last_name = parts.slice(1).join(' ') || '';
            }
            setProfile(p);
            baselineNicknameNorm.current = normalizeNicknameForStorage(p.nickname || '');
            
            // Sincronizar estados de suscripción con lo que acaba de llegar del servidor
            const mode = p.subscription_mode || (p.subscription_enabled ? 'profile_only' : 'none');
            setSubMode(mode as any);
            setSubEnabled(Boolean(p.subscription_enabled));
            setSubBenefits(p.subscription_benefits || '');
            setSubPriceDaily(p.subscription_price_daily ?? '');
            setSubPriceWeekly(p.subscription_price_weekly ?? '');
            setSubPriceMonthly(p.subscription_price_monthly ?? '');
            setSubPriceSixMonths(p.subscription_price_six_months ?? '');
            setCanalBenefits(p.canal_subscription_benefits || '');
            setCanalPriceDaily(p.canal_subscription_price_daily ?? '');
            setCanalPriceWeekly(p.canal_subscription_price_weekly ?? '');
            setCanalPriceMonthly(p.canal_subscription_price_monthly ?? '');
            setCanalPriceSixMonths(p.canal_subscription_price_six_months ?? '');
        }
    };

    const uploadIne = async (purpose: 'ine_front' | 'ine_back', file: File) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const tok = sessionData.session?.access_token;
        if (!tok) {
            alert('No hay sesión. Recarga la página.');
            return;
        }
        setIneUploading(purpose === 'ine_front' ? 'front' : 'back');
        try {
            const form = new FormData();
            form.append('files', file);
            form.append('purpose', purpose);
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${tok}` },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.urls?.[0]) {
                alert(data.error || 'No se pudo subir la imagen');
                return;
            }
            const url = data.urls[0];
            updateField(purpose === 'ine_front' ? 'ine_front_url' : 'ine_back_url', url);
            alert('Imagen subida. Pulsa «Guardar todos los cambios» para conservarla en tu perfil.');
        } catch (e: any) {
            alert(e?.message || 'Error al subir');
        } finally {
            setIneUploading(null);
        }
    };

    const uploadAvatar = async (file: File) => {
        const { data: sessionData } = await supabase.auth.getSession();
        const tok = sessionData.session?.access_token;
        if (!tok) {
            alert('No hay sesión. Recarga la página.');
            return;
        }
        setAvatarUploading(true);
        try {
            const form = new FormData();
            form.append('files', file);
            form.append('purpose', 'avatar');
            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${tok}` },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.urls?.[0]) {
                alert(data.error || 'No se pudo subir la foto de perfil');
                return;
            }
            const nextAvatar = String(data.urls[0] || '').trim();
            if (nextAvatar) {
                setProfile((prev: any) => ({ ...prev, avatar_url: nextAvatar }));
                alert('Foto de perfil actualizada.');
            }
        } catch (e: any) {
            alert(e?.message || 'Error al subir la foto de perfil');
        } finally {
            setAvatarUploading(false);
        }
    };

    const submitCreatorApplication = async () => {
        const { data: sessionData } = await supabase.auth.getSession();
        const tok = sessionData.session?.access_token;
        if (!tok) return;
        setCreatorSubmitting(true);
        try {
            const res = await fetch('/api/profile/creator-application', {
                method: 'POST',
                headers: { authorization: `Bearer ${tok}` },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                alert(data.error || 'No se pudo enviar la solicitud');
                return;
            }
            await reloadProfile(tok);
            alert('Solicitud enviada. El equipo la revisará pronto.');
        } finally {
            setCreatorSubmitting(false);
        }
    };

    const canChangeNickname = nicknameCooldownAllowsChange(profile.nickname_changed_at);
    const lastParts = String(profile.last_name || '').trim().split(/\s+/).filter(Boolean);
    const paternalLastName = lastParts[0] || '';
    const maternalLastName = lastParts.slice(1).join(' ');

    useEffect(() => {
        if (!token || !canChangeNickname) {
            setNickAvail('idle');
            return;
        }
        const raw = profile.nickname ?? '';
        const normalized = normalizeNicknameForStorage(raw);
        if (!normalized) {
            setNickAvail('idle');
            return;
        }
        const fmt = validateNicknameFormat(normalized);
        if (!fmt.ok) {
            setNickAvail('invalid');
            return;
        }

        const ctrl = new AbortController();
        const t = window.setTimeout(async () => {
            setNickAvail('checking');
            try {
                const res = await fetch(
                    `/api/profile/check-nickname?nickname=${encodeURIComponent(raw)}`,
                    { headers: { authorization: `Bearer ${token}` }, signal: ctrl.signal }
                );
                const data = await res.json().catch(() => ({}));
                if (ctrl.signal.aborted) return;
                if (data.reason === 'own' || data.own) setNickAvail('available_own');
                else if (data.available) setNickAvail('available');
                else if (data.reason === 'invalid') setNickAvail('invalid');
                else setNickAvail('taken');
            } catch {
                if (!ctrl.signal.aborted) setNickAvail('idle');
            }
        }, 450);
        return () => {
            ctrl.abort();
            window.clearTimeout(t);
        };
    }, [profile.nickname, token, canChangeNickname]);

    const postalCityOpts = useMemo(
        () =>
            postalPlaces.length
                ? cityCandidatesFromProfileLookup(postalPlaces, postalMunicipioSuggestions)
                : [],
        [postalPlaces, postalMunicipioSuggestions]
    );
    const postalCitySelectValue = postalCityOpts.includes(postalCityChoice)
        ? postalCityChoice
        : postalCityOpts[0] || '';

    if (loading) {
        return <div className="p-6"><div className="animate-pulse space-y-4"><div className="h-8 bg-gray-200 rounded w-48" /><div className="h-64 bg-gray-200 rounded-xl" /></div></div>;
    }

    const creatorReq = evaluateCreatorRequirements(profile);
    const creatorGate = canSubmitCreatorApplication(profile, profile.creator_application_status);
    const appStatus = String(profile.creator_application_status || 'none').toLowerCase();

    return (
        <div className="p-6 max-w-3xl">
            <h1 className="text-2xl font-bold text-gray-900 mb-2 flex items-center gap-2">
                <User className="w-6 h-6 text-gray-500" /> Mi Perfil
            </h1>
            <p className="text-sm text-gray-600 mb-6">
                Los cambios (dirección, redes, banco, etc.) se aplican al guardar; hay botones en «Dirección», «Datos bancarios» y al pie de la página.
            </p>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
                {/* Avatar header */}
                <div className="bg-gradient-to-r from-red-600 to-pink-600 p-6 flex items-center gap-4">
                    <ProfileAvatarRingFrame
                        variant="profile"
                        colorKey={normalizeAvatarRingColor(profile.avatar_ring_color)}
                        className="h-20 w-20 text-2xl font-bold text-white"
                    >
                        <img src={profile.avatar_url || DEFAULT_AVATAR_IMAGE} alt="" className="h-full w-full object-cover" />
                    </ProfileAvatarRingFrame>
                    <div>
                        <p className="text-white font-bold text-lg">{profile.full_name || 'Sin nombre'}</p>
                        <p className="text-white/70 text-sm">{user?.email}</p>
                    </div>
                </div>

                <div className="px-6 py-5 border-b border-gray-100 bg-white">
                    <div className="mb-5 rounded-xl border border-pink-100 bg-pink-50/60 p-4">
                        <p className="text-sm font-semibold text-gray-900 mb-1">Foto de perfil (Web, Android y iOS en navegador)</p>
                        <p className="text-xs text-gray-600 mb-3">
                            Este cambio se refleja en toda la plataforma: perfil público, publicaciones, historias y chat.
                        </p>
                        <div className="flex flex-wrap items-center gap-3">
                            <label className="inline-flex items-center gap-2 rounded-xl bg-pink-600 hover:bg-pink-700 text-white px-4 py-2 text-sm font-semibold cursor-pointer disabled:opacity-50">
                                {avatarUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
                                {avatarUploading ? 'Subiendo foto…' : 'Cambiar foto de perfil'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={avatarUploading}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void uploadAvatar(f);
                                        e.currentTarget.value = '';
                                    }}
                                />
                            </label>
                            <span className="text-[11px] text-gray-500">Formatos recomendados: JPG, PNG o WebP.</span>
                        </div>
                    </div>

                    <p className="text-sm font-semibold text-gray-900 mb-1">Color del borde del avatar</p>
                    <p className="text-xs text-gray-500 mb-3">
                        Estilo tipo historias: se aplica en tu foto en el perfil público, publicaciones e historias.
                    </p>
                    <div className="space-y-4">
                        <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Colores sólidos</p>
                            <div className="flex flex-wrap gap-2">
                                {AVATAR_RING_SOLID_KEYS.map((key) => {
                                    const selected = normalizeAvatarRingColor(profile.avatar_ring_color) === key;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => updateField('avatar_ring_color', key)}
                                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-all ${
                                                selected
                                                    ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900 ring-offset-1'
                                                    : 'border-gray-200 bg-white hover:bg-gray-50'
                                            }`}
                                        >
                                            <span
                                                className="h-5 w-5 shrink-0 rounded-full ring-2 ring-white shadow"
                                                style={{ backgroundColor: AVATAR_RING_HEX[key] }}
                                                aria-hidden
                                            />
                                            {AVATAR_RING_LABELS[key]}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div>
                            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">Combinaciones bicromo</p>
                            <div className="flex flex-wrap gap-2">
                                {AVATAR_RING_BICOLOR_KEYS.map((key) => {
                                    const selected = normalizeAvatarRingColor(profile.avatar_ring_color) === key;
                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => updateField('avatar_ring_color', key)}
                                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-all ${
                                                selected
                                                    ? 'border-gray-900 bg-gray-50 ring-2 ring-gray-900 ring-offset-1'
                                                    : 'border-gray-200 bg-white hover:bg-gray-50'
                                            }`}
                                        >
                                            <span
                                                className="h-5 w-5 shrink-0 rounded-full ring-2 ring-white shadow"
                                                style={{ background: AVATAR_RING_BICOLOR_GRADIENT[key] }}
                                                aria-hidden
                                            />
                                            {AVATAR_RING_LABELS[key]}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => void handleSaveRingColor()}
                            disabled={ringSaving}
                            className="inline-flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            {ringSaving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                            {ringSaving ? 'Guardando…' : 'Guardar color'}
                        </button>
                    </div>
                </div>

                {/* Módulo de Identidad */}
                <div className="p-6 border-b border-gray-100 space-y-5">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5 mb-4">
                        <User className="w-4 h-4 text-gray-400" /> Información de Identidad
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Nombre(s)</label>
                            <input
                                value={profile.first_name || ''}
                                onChange={(e) => updateField('first_name', e.target.value)}
                                placeholder="Tus nombres"
                                maxLength={80}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                            />
                            <p className="text-[11px] text-gray-500 mt-1">Puedes actualizarlo cuando quieras; se guarda al pulsar «Guardar perfil».</p>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Apellido paterno</label>
                            <input
                                value={paternalLastName}
                                onChange={(e) => {
                                    const next = `${e.target.value} ${maternalLastName}`.trim();
                                    updateField('last_name', next);
                                }}
                                placeholder="Apellido paterno"
                                maxLength={80}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                            />
                            <p className="text-[11px] text-gray-500 mt-1">Incluye paterno y materno; puedes corregirlos cuando quieras.</p>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Apellido materno</label>
                            <input
                                value={maternalLastName}
                                onChange={(e) => {
                                    const next = `${paternalLastName} ${e.target.value}`.trim();
                                    updateField('last_name', next);
                                }}
                                placeholder="Apellido materno"
                                maxLength={80}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                            />
                            <p className="text-[11px] text-gray-500 mt-1">Requerido para el perfil; puedes corregirlo cuando quieras.</p>
                        </div>

                        <div className="md:col-span-2">
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Apodo (único)</label>
                            <div className="relative">
                                <input
                                    value={profile.nickname || ''}
                                    onChange={(e) => updateField('nickname', e.target.value)}
                                    placeholder="usuario_ejemplo"
                                    maxLength={32}
                                    disabled={!canChangeNickname}
                                    className={`w-full px-4 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2 focus:ring-red-200 pr-12 ${
                                        canChangeNickname
                                            ? 'border-gray-200 bg-white text-gray-900'
                                            : 'border-gray-200 bg-gray-100 text-gray-700 cursor-not-allowed'
                                    }`}
                                />
                                {canChangeNickname && normalizeNicknameForStorage(profile.nickname || '').length >= 3 && (
                                    <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none flex items-center justify-center">
                                        {nickAvail === 'checking' && <Loader2 className="w-5 h-5 animate-spin text-gray-400" />}
                                        {(nickAvail === 'available' || nickAvail === 'available_own') && (
                                            <span
                                                className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-500 shadow-sm"
                                                title={nickAvail === 'available_own' ? 'Este es tu apodo actual' : 'Apodo disponible'}
                                            >
                                                <Check className="w-4 h-4 text-white" strokeWidth={3} />
                                            </span>
                                        )}
                                        {(nickAvail === 'taken' || nickAvail === 'invalid') && (
                                            <span
                                                className="flex h-7 w-7 items-center justify-center rounded-full bg-red-500 shadow-sm"
                                                title={nickAvail === 'invalid' ? 'Formato no válido' : 'Apodo no disponible'}
                                            >
                                                <X className="w-4 h-4 text-white" strokeWidth={3} />
                                            </span>
                                        )}
                                    </div>
                                )}
                            </div>
                            <p className="text-[11px] text-gray-500 mt-1">
                                Solo letras, números y _. No puede repetirse: es tu @ en la app. Máximo un cambio cada 15 días.
                            </p>
                            {!canChangeNickname && profile.nickname_changed_at && (
                                <p className="text-[11px] text-amber-800 mt-1 font-medium">
                                    Podrás cambiar el apodo de nuevo el {nextNicknameChangeLabel(String(profile.nickname_changed_at))}.
                                </p>
                            )}
                        </div>

                        {[
                            { label: 'Nombre de tienda (Opcional)', field: 'store_name', placeholder: 'Mi Tienda Live', maxLength: 120, hint: '' },
                            { label: 'Teléfono', field: 'phone', placeholder: '+52 ...', maxLength: 30, hint: '' },
                        ].map(({ label, field, placeholder, maxLength, hint }) => (
                            <div key={field}>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">{label}</label>
                                <input
                                    value={profile[field] || ''}
                                    onChange={(e) => updateField(field, e.target.value)}
                                    placeholder={placeholder}
                                    maxLength={maxLength}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 bg-white text-gray-900"
                                />
                                {hint ? <p className="text-[11px] text-gray-500 mt-1">{hint}</p> : null}
                            </div>
                        ))}
                    </div>
                    <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-1.5">Presentación (Tipo Threads)</label>
                        <textarea
                            value={profile.bio || ''} onChange={e => updateField('bio', e.target.value)}
                            placeholder="Cuéntale al mundo sobre ti..."
                            rows={3}
                            maxLength={5000}
                            className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 resize-none"
                        />
                    </div>
                </div>

                {/* Módulo Personal y Demográfico */}
                <div className="p-6 border-b border-gray-100 bg-gray-50/50 space-y-5">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5 mb-4">
                        <Calendar className="w-4 h-4 text-gray-400" /> Datos Personales y Demográficos
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Fecha de Nacimiento</label>
                            <input
                                type="date"
                                value={profile.birth_date || ''} onChange={e => updateField('birth_date', e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Género</label>
                            <select
                                value={profile.gender || ''} onChange={e => updateField('gender', e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 bg-white"
                            >
                                <option value="">Selecciona...</option>
                                <option value="Masculino">Masculino</option>
                                <option value="Femenino">Femenino</option>
                                <option value="No binario">No binario</option>
                                <option value="Otros">Otros</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Estado Civil</label>
                            <select
                                value={profile.marital_status || ''} onChange={e => updateField('marital_status', e.target.value)}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 bg-white"
                            >
                                <option value="">Selecciona...</option>
                                <option value="Soltero/a">Soltero/a</option>
                                <option value="Casado/a">Casado/a</option>
                                <option value="Divorciado/a">Divorciado/a</option>
                                <option value="Viudo/a">Viudo/a</option>
                                <option value="Unión Libre">Unión Libre</option>
                                <option value="Ahorita NO gracias estoy viendo">Ahorita NO gracias estoy viendo</option>
                            </select>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Trabajo Actual</label>
                            <div className="relative">
                                <Briefcase className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    value={profile.current_job || ''} onChange={e => updateField('current_job', e.target.value)}
                                    placeholder="Ej: Emprendedor, Diseñador..."
                                    className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Módulo Social */}
                <div className="p-6 border-b border-gray-100 space-y-5">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5 mb-4">
                        <Globe className="w-4 h-4 text-gray-400" /> Redes Sociales
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                            { label: 'TikTok', field: 'social_tiktok', icon: '🎵', placeholder: 'URL de tu perfil' },
                            { label: 'Instagram', field: 'social_instagram', icon: '📸', placeholder: 'URL de tu perfil' },
                            { label: 'Facebook', field: 'social_facebook', icon: '📘', placeholder: 'URL de tu perfil' },
                            { label: 'Threads', field: 'social_threads', icon: '🧵', placeholder: 'URL de tu perfil' },
                            { label: 'X (Twitter)', field: 'social_x', icon: '🐦', placeholder: 'URL de tu perfil' },
                        ].map(({ label, field, icon, placeholder }) => (
                            <div key={field}>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">{icon} {label}</label>
                                <input
                                    value={profile[field] || ''} onChange={e => updateField(field, e.target.value)}
                                    placeholder={placeholder}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                                />
                            </div>
                        ))}
                    </div>
                </div>

                {/* Módulo Domiciliario y Ubicación */}
                <div className="p-6 space-y-5 bg-gray-50/50">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5 mb-2">
                        <MapPin className="w-4 h-4 text-gray-400" /> Dirección y Facturación
                    </h3>
                    <p className="text-xs text-gray-500 mb-4">La dirección detallada es privada. Solo se usará para envíos y facturación.</p>

                    <div className="rounded-xl border border-teal-100 bg-teal-50/50 p-4 mb-4">
                        <label className="block text-sm font-semibold text-gray-800 mb-1.5">Código postal (México)</label>
                        <div className="flex flex-wrap gap-2 items-center">
                            <input
                                value={profile.address_postal_code || ''}
                                onChange={(e) => updateField('address_postal_code', e.target.value.replace(/\D/g, '').slice(0, 5))}
                                readOnly={postalPlaces.length > 0}
                                title={postalPlaces.length > 0 ? 'Cierra los selectores de colonia/municipio para editar el CP' : undefined}
                                placeholder="Ej. 06470"
                                maxLength={5}
                                inputMode="numeric"
                                className={`w-36 px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-200 ${
                                    postalPlaces.length > 0 ? 'bg-gray-100 text-gray-700 cursor-not-allowed' : ''
                                }`}
                            />
                            <button
                                type="button"
                                onClick={() => void lookupPostalMx()}
                                disabled={postalLookupBusy}
                                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-sm font-bold hover:bg-teal-700 disabled:opacity-50"
                            >
                                {postalLookupBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                                Autollenar colonia / estado
                            </button>
                        </div>
                        <p className="text-[11px] text-gray-600 mt-2 leading-relaxed">
                            Colonias vía Zippopotam; municipio o ciudad vía OpenStreetMap por código postal. Si no coincide, elige o edita a mano y guarda el perfil (CP, colonia, municipio y estado se guardan al guardar).
                        </p>
                    </div>

                    {postalPlaces.length > 0 ? (
                        <div className="rounded-xl border border-teal-200 bg-white p-4 space-y-3 mb-4">
                            <p className="text-xs text-gray-600">
                                Elige colonia y municipio o ciudad. Código postal, colonia, estado y municipio quedan bloqueados en los campos de abajo hasta que pulses «Cerrar selectores y editar a mano».
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">Colonia / asentamiento</label>
                                    <select
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-200 bg-white"
                                        value={String(postalPickIndex)}
                                        onChange={(e) => {
                                            const i = Number(e.target.value);
                                            if (!Number.isFinite(i) || !postalPlaces[i]) return;
                                            setPostalPickIndex(i);
                                            const row = postalPlaces[i];
                                            const city = pickDefaultCityForRow(row, postalPlaces, postalMunicipioSuggestions);
                                            setPostalCityChoice(city);
                                            setProfile((prev: any) => ({
                                                ...prev,
                                                address_neighborhood: row.settlement,
                                                address_state: row.state,
                                                address_city: city || prev.address_city,
                                            }));
                                        }}
                                    >
                                        {postalPlaces.map((pl, i) => (
                                            <option key={`${pl.settlement}-${i}`} value={String(i)}>
                                                {pl.settlement || `Opción ${i + 1}`}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-semibold text-gray-700 mb-1.5">Municipio o ciudad (por CP, no colonias)</label>
                                    <select
                                        className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-200 bg-white"
                                        value={postalCitySelectValue}
                                        onChange={(e) => {
                                            const v = e.target.value;
                                            setPostalCityChoice(v);
                                            updateField('address_city', v);
                                        }}
                                    >
                                        {postalCityOpts.length ? (
                                            postalCityOpts.map((c) => (
                                                <option key={c} value={c}>
                                                    {c}
                                                </option>
                                            ))
                                        ) : (
                                            <option value="">— Sin sugerencias —</option>
                                        )}
                                    </select>
                                </div>
                            </div>
                            <button
                                type="button"
                                className="text-xs font-semibold text-teal-700 hover:text-teal-900 underline"
                                onClick={() => {
                                    setPostalPlaces([]);
                                    setPostalPickIndex(0);
                                    setPostalCityChoice('');
                                    setPostalMunicipioSuggestions([]);
                                }}
                            >
                                Cerrar selectores y editar colonia / ciudad a mano
                            </button>
                        </div>
                    ) : null}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {[
                            { label: 'Calle', field: 'address_street', placeholder: 'Avenida Siempre Viva' },
                            { label: 'Número (Ext/Int)', field: 'address_number', placeholder: '742' },
                            { label: 'Colonia', field: 'address_neighborhood', placeholder: 'Centro' },
                            { label: 'Estado', field: 'address_state', placeholder: 'CDMX' },
                            { label: 'Municipio / Ciudad', field: 'address_city', placeholder: 'Cuauhtémoc' },
                            { label: 'Entre Calles', field: 'address_cross_streets', placeholder: 'Entre X y Y' },
                        ].map(({ label, field, placeholder }) => {
                            const cpPickerLocks =
                                postalPlaces.length > 0 &&
                                (field === 'address_neighborhood' ||
                                    field === 'address_state' ||
                                    field === 'address_city');
                            return (
                            <div key={field}>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">{label}</label>
                                <input
                                    value={profile[field] || ''}
                                    onChange={(e) => {
                                        if (cpPickerLocks) return;
                                        updateField(field, e.target.value);
                                    }}
                                    readOnly={Boolean(cpPickerLocks)}
                                    title={cpPickerLocks ? 'Edita con los selectores de arriba o ciérralos para escribir a mano' : undefined}
                                    placeholder={placeholder}
                                    className={`w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 ${
                                        cpPickerLocks ? 'bg-gray-100 text-gray-800 cursor-not-allowed' : ''
                                    }`}
                                />
                            </div>
                            );
                        })}
                        <div className="md:col-span-2">
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">Referencias</label>
                            <textarea
                                value={profile.address_references || ''} onChange={e => updateField('address_references', e.target.value)}
                                placeholder="Portón rojo, al lado de la farmacia..."
                                rows={2}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 resize-none"
                            />
                        </div>
                    </div>

                    <div className="mt-6 pt-6 border-t border-gray-200">
                        <label className="block text-sm font-bold text-gray-900 mb-1.5">Ubicación para Negocios (Maps)</label>
                        <p className="text-xs text-gray-500 mb-3">Si tienes un local físico, pega aquí el enlace de ubicación en el mapa.</p>
                        <div className="relative mb-3">
                            <LinkIcon className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                value={profile.google_maps_url || ''} onChange={e => updateField('google_maps_url', e.target.value)}
                                placeholder="https://maps.app.goo.gl/..."
                                className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer mt-3">
                            <input
                                type="checkbox"
                                checked={profile.show_location_publicly || false}
                                onChange={e => updateField('show_location_publicly', e.target.checked)}
                                className="w-4 h-4 text-red-600 rounded border-gray-300 focus:ring-red-500"
                            />
                            <span className="text-sm font-medium text-gray-700">Mostrar enlace de ubicación visible en mi Perfil Público</span>
                        </label>
                    </div>

                    <div className="pt-4 border-t border-gray-300 space-y-3">
                        <p className="text-xs text-gray-600 leading-relaxed">
                            Calle, colonia, referencias, Maps y la casilla de visibilidad <span className="font-semibold text-gray-800">solo se guardan al pulsar guardar</span> (igual que el resto del perfil).
                        </p>
                        <button
                            type="button"
                            onClick={() => void handleSave()}
                            disabled={saving}
                            className="inline-flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Guardando…
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" />
                                    Guardar perfil (dirección y ubicación)
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Banking Data */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
                <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-6 py-4 flex items-center gap-3">
                    <Building2 className="w-5 h-5 text-white" />
                    <div>
                        <p className="text-white font-bold">Datos Bancarios</p>
                        <p className="text-white/70 text-xs">Para recibir pagos de tus ventas y eventos</p>
                    </div>
                </div>
                <div className="p-6 space-y-5">
                    <div className="flex items-center gap-2 bg-green-50 rounded-xl px-4 py-2.5 border border-green-100">
                        <Shield className="w-4 h-4 text-green-600 flex-shrink-0" />
                        <p className="text-xs text-green-700 font-medium">Tu información bancaria está protegida y cifrada</p>
                    </div>

                    {[
                        { label: 'Banco', field: 'bank_name', placeholder: 'Ej: BBVA, Banorte, Santander...' },
                        { label: 'CLABE Interbancaria', field: 'clabe', placeholder: '18 dígitos' },
                        { label: 'Titular de la cuenta', field: 'bank_holder_name', placeholder: 'Nombre completo del titular' },
                        { label: 'RFC', field: 'rfc', placeholder: 'RFC con homoclave (13 caracteres)' },
                    ].map(({ label, field, placeholder }) => (
                        <div key={field}>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">{label}</label>
                            <input
                                value={profile[field] || ''} onChange={e => updateField(field, e.target.value)}
                                placeholder={placeholder}
                                className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                            />
                            {field === 'rfc' && taxRates ? (
                                <p className="text-[11px] text-gray-600 mt-1.5 leading-relaxed">
                                    Retenciones orientativas para pagos a creadores:{' '}
                                    {hasValidRfcShape(profile.rfc) ? (
                                        <>
                                            con RFC válido en plataforma, IVA {taxRates.iva_with_rfc}% e ISR {taxRates.isr_with_rfc}%.
                                        </>
                                    ) : (
                                        <>
                                            sin RFC válido, IVA {taxRates.iva_no_rfc}% e ISR {taxRates.isr_no_rfc}%. Registra tu RFC para
                                            aplicar la tarifa reducida.
                                        </>
                                    )}
                                </p>
                            ) : null}
                        </div>
                    ))}
                    <div className="pt-4 border-t border-gray-200 space-y-3">
                        <p className="text-xs text-gray-600 leading-relaxed">
                            Los datos de banco, CLABE, titular y RFC <span className="font-semibold text-gray-800">solo se guardan al pulsar guardar</span>
                            (no hay autoguardado). Puedes usar este botón o el rojo «Guardar todos los cambios» al final de la página.
                        </p>
                        <button
                            type="button"
                            onClick={() => void handleSave()}
                            disabled={saving}
                            className="inline-flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white font-semibold px-5 py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Guardando…
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" />
                                    Guardar perfil (banco y RFC)
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>

            {/* Creador de contenido */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
                <div className="bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-4 flex items-center gap-3">
                    <Award className="w-5 h-5 text-white" />
                    <div>
                        <p className="text-white font-bold">Creador de contenido</p>
                        <p className="text-white/90 text-xs">
                            Solicita la insignia amarilla. Debes cumplir los requisitos y guardar tu perfil antes de enviar.
                        </p>
                    </div>
                </div>
                <div className="p-6 space-y-5">
                    <div className="rounded-xl border border-amber-100 bg-amber-50/60 px-4 py-3 text-sm text-amber-950">
                        <p className="font-semibold mb-2">Estado de tu solicitud</p>
                        {appStatus === 'none' && <p className="text-amber-900/90">Aún no has enviado solicitud.</p>}
                        {appStatus === 'pending' && <p className="text-amber-900 font-medium">En revisión por el equipo.</p>}
                        {appStatus === 'approved' && <p className="text-emerald-800 font-medium">Aprobada: ya puedes mostrar la insignia de creador.</p>}
                        {appStatus === 'rejected' && (
                            <p className="text-red-800 font-medium">
                                Rechazada. Corrige lo indicado (si hubo nota del equipo) y vuelve a enviar cuando cumplas todo.
                            </p>
                        )}
                    </div>

                    <div>
                        <p className="text-sm font-bold text-gray-900 mb-2">Requisitos</p>
                        <ul className="space-y-1.5">
                            {creatorReq.checks.map((c) => (
                                <li key={c.label} className="flex items-start gap-2 text-sm">
                                    {c.ok ? (
                                        <Check className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                                    ) : (
                                        <X className="w-4 h-4 text-red-500 shrink-0 mt-0.5" />
                                    )}
                                    <span className={c.ok ? 'text-gray-700' : 'text-gray-600'}>{c.label}</span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">INE — frente (imagen)</label>
                            <p className="text-[11px] text-gray-500 mb-2">Visible solo para administradores al revisar tu solicitud.</p>
                            {isStoredIneImageUrl(profile.ine_front_url) ? (
                                <a
                                    href={profile.ine_front_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-blue-600 hover:underline block mb-2"
                                >
                                    Ver INE frente actual
                                </a>
                            ) : profile.ine_front_url ? (
                                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 mb-2">
                                    Hay un enlace guardado que no es una INE subida con este botón. Sube de nuevo el frente para
                                    reemplazarlo.
                                </p>
                            ) : null}
                            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-medium cursor-pointer hover:bg-gray-100">
                                <ImagePlus className="w-4 h-4" />
                                {ineUploading === 'front' ? 'Subiendo…' : 'Subir frente'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={ineUploading !== null}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void uploadIne('ine_front', f);
                                        e.currentTarget.value = '';
                                    }}
                                />
                            </label>
                        </div>
                        <div>
                            <label className="block text-sm font-semibold text-gray-700 mb-1.5">INE — reverso (imagen)</label>
                            <p className="text-[11px] text-gray-500 mb-2">Sube ambos lados por separado.</p>
                            {isStoredIneImageUrl(profile.ine_back_url) ? (
                                <a
                                    href={profile.ine_back_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-xs text-blue-600 hover:underline block mb-2"
                                >
                                    Ver INE reverso actual
                                </a>
                            ) : profile.ine_back_url ? (
                                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1.5 mb-2">
                                    Hay un enlace guardado que no es una INE subida con este botón. Sube de nuevo el reverso para
                                    reemplazarlo.
                                </p>
                            ) : null}
                            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-medium cursor-pointer hover:bg-gray-100">
                                <ImagePlus className="w-4 h-4" />
                                {ineUploading === 'back' ? 'Subiendo…' : 'Subir reverso'}
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={ineUploading !== null}
                                    onChange={(e) => {
                                        const f = e.target.files?.[0];
                                        if (f) void uploadIne('ine_back', f);
                                        e.currentTarget.value = '';
                                    }}
                                />
                            </label>
                        </div>
                    </div>

                    {/* ── SECCIÓN DE CONTRATO ───────────────────────────── */}
                    <div className="pt-6 border-t border-gray-100">
                        <h4 className="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
                            <Lock className="w-4 h-4 text-amber-500" /> Contrato de Prestación de Servicios
                        </h4>
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-100 space-y-4">
                            <p className="text-xs text-gray-600 leading-relaxed">
                                Para activar la monetización, debes descargar el contrato personalizado, firmarlo y subirlo en formato PDF. 
                                <span className="block mt-1 font-semibold">Versión del documento: {CONTRACT_VERSION}</span>
                            </p>

                            <div className="flex flex-wrap gap-3">
                                <button
                                    type="button"
                                    onClick={() => {
                                        const name = profile.full_name || [profile.first_name, profile.last_name].filter(Boolean).join(' ');
                                        if (!name.trim()) {
                                            alert('Por favor completa tu nombre real en la sección de Identidad antes de descargar el contrato.');
                                            return;
                                        }
                                        generateCreatorPDF(name);
                                    }}
                                    className="px-4 py-2 bg-white border border-gray-200 rounded-xl text-xs font-bold text-gray-700 hover:bg-gray-50 transition-colors shadow-sm flex items-center gap-2"
                                >
                                    📥 Descargar Contrato Personalizado
                                </button>

                                <label className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-xs font-bold cursor-pointer transition-colors shadow-sm flex items-center gap-2">
                                    {contractUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : '📄 Subir Contrato Firmado (PDF)'}
                                    <input
                                        type="file"
                                        accept="application/pdf"
                                        className="hidden"
                                        disabled={contractUploading}
                                        onChange={async (e) => {
                                            const f = e.target.files?.[0];
                                            if (!f) return;
                                            if (f.type !== 'application/pdf') {
                                                alert('Por favor sube el archivo en formato PDF.');
                                                return;
                                            }
                                            const { data: sessionData } = await supabase.auth.getSession();
                                            const tok = sessionData.session?.access_token;
                                            if (!tok) return;

                                            setContractUploading(true);
                                            try {
                                                const form = new FormData();
                                                form.append('file', f);
                                                const res = await fetch('/api/creator/upload-contract', {
                                                    method: 'POST',
                                                    headers: { authorization: `Bearer ${tok}` },
                                                    body: form,
                                                });
                                                const data = await res.json();
                                                if (res.ok) {
                                                    alert('Contrato subido y vinculado correctamente.');
                                                    await reloadProfile(tok);
                                                } else {
                                                    alert(data.error || 'Error al subir contrato');
                                                }
                                            } catch {
                                                alert('Error de conexión');
                                            } finally {
                                                setContractUploading(false);
                                                e.currentTarget.value = '';
                                            }
                                        }}
                                    />
                                </label>
                            </div>

                            {profile.creator_contract_url && (
                                <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-50 border border-emerald-100">
                                    <CheckCircle className="w-4 h-4 text-emerald-600" />
                                    <span className="text-xs text-emerald-800 font-medium">Contrato vigente subido el {new Date(profile.creator_contract_uploaded_at).toLocaleDateString()}</span>
                                    <a href={profile.creator_contract_url} target="_blank" className="text-[10px] text-emerald-700 underline ml-auto">Ver copia</a>
                                </div>
                            )}

                            <label className="flex items-start gap-2 cursor-pointer pt-2 group">
                                <input
                                    type="checkbox"
                                    checked={acceptedContractVersion}
                                    onChange={(e) => setAcceptedContractVersion(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 text-amber-600 rounded border-gray-300 focus:ring-amber-500"
                                />
                                <span className="text-xs text-gray-700 font-medium group-hover:text-gray-900 transition-colors">
                                    Confirmo que he leído íntegramente el Contrato de Prestación de Servicios Digitales versión {CONTRACT_VERSION} y acepto sus términos y condiciones fiscales.
                                </span>
                            </label>
                        </div>
                    </div>
                </div>

                <div className="p-6 bg-gray-50 border-t border-gray-100 space-y-4">
                    <p className="text-xs text-gray-500 italic">
                        Nota: La aprobación de creador requiere la validación de tu INE, identidad, datos bancarios y el contrato firmado.
                    </p>
                    <button
                        type="button"
                        onClick={() => {
                            if (!acceptedContractVersion) {
                                alert('Debes marcar la casilla de aceptación del contrato antes de enviar la solicitud.');
                                return;
                            }
                            void submitCreatorApplication();
                        }}
                        disabled={
                            creatorSubmitting || 
                            !creatorGate.ok || 
                            !acceptedContractVersion || 
                            !profile.creator_contract_url
                        }
                        className="w-full inline-flex items-center justify-center gap-2 bg-amber-500 hover:bg-amber-600 text-white font-bold px-6 py-3 rounded-xl transition-all shadow-md disabled:bg-gray-300 disabled:shadow-none disabled:cursor-not-allowed"
                    >
                        {creatorSubmitting ? (
                            <>
                                <Loader2 className="w-5 h-5 animate-spin" />
                                Enviando solicitud...
                            </>
                        ) : (
                            <>
                                <Award className="w-5 h-5" />
                                {appStatus === 'none' ? 'Enviar solicitud de Creador' : 'Reenviar solicitud'}
                            </>
                        )}
                    </button>
                    {!creatorGate.ok && appStatus !== 'pending' && (
                        <p className="text-[11px] text-red-600 text-center font-medium mt-2">
                            {creatorGate.reason}
                        </p>
                    )}
                </div>
            </div>

            {/* ── Suscripciones ─────────────────────────────────────── */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden mb-6">
                <div className="p-5 border-b border-gray-100">
                    <h3 className="text-sm font-bold text-gray-900 flex items-center gap-1.5">
                        <Sparkles className="w-4 h-4 text-amber-500" /> Suscripciones (PocketCash)
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 leading-relaxed">
                        Elige cómo quieres cobrar suscripciones. GoPocket retiene <strong>13% + IVA</strong> de cada cobro.
                    </p>
                </div>

                <div className="p-5 space-y-6">
                    {/* ── Selector de modo ── */}
                    <div>
                        <p className="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3">Elige tu modelo de suscripción</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2">
                            {([
                                { id: 'none' as const, Icon: Ban, label: 'Sin suscripción', desc: 'No cobras nada. No aparece botón de suscribirse.', color: 'text-gray-500', bg: 'bg-gray-50', border: 'border-gray-400' },
                                { id: 'profile_only' as const, Icon: Users, label: 'Solo perfil', desc: 'Botón de suscripción solo en tu perfil con precio propio.', color: 'text-violet-600', bg: 'bg-violet-50', border: 'border-violet-500' },
                                { id: 'canal_only' as const, Icon: Tv2, label: 'Solo canal', desc: 'Botón de suscripción solo en tu canal de video con precio propio.', color: 'text-blue-600', bg: 'bg-blue-50', border: 'border-blue-500' },
                                { id: 'unified' as const, Icon: Zap, label: 'Precio unificado', desc: 'Un solo pago: quien pague queda suscrito en perfil y canal.', color: 'text-[#E91E63]', bg: 'bg-pink-50', border: 'border-[#E91E63]' },
                                { id: 'separate' as const, Icon: SplitSquareHorizontal, label: 'Precios separados', desc: 'Perfil y canal tienen precios distintos e independientes.', color: 'text-amber-600', bg: 'bg-amber-50', border: 'border-amber-500' },
                            ] as const).map(({ id, Icon, label, desc, color, bg, border }) => (
                                <button
                                    key={id}
                                    type="button"
                                    onClick={() => setSubMode(id)}
                                    className={`flex items-start gap-3 rounded-xl border-2 p-3.5 text-left transition-all ${
                                        subMode === id
                                            ? `${border} ${bg} shadow-sm`
                                            : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
                                    }`}
                                >
                                    <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${subMode === id ? bg : 'bg-gray-100'}`}>
                                        <Icon className={`h-4 w-4 ${subMode === id ? color : 'text-gray-400'}`} />
                                    </div>
                                    <div>
                                        <p className={`text-sm font-black ${subMode === id ? color : 'text-gray-700'}`}>{label}</p>
                                        <p className="text-[11px] text-gray-500 mt-0.5 leading-snug">{desc}</p>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* ── Formulario de Perfil ── */}
                    {(subMode === 'profile_only' || subMode === 'unified' || subMode === 'separate') && (
                        <div className="rounded-xl border border-violet-100 bg-violet-50/40 p-4 space-y-4">
                            <p className="text-xs font-black text-violet-700 uppercase tracking-widest flex items-center gap-1.5">
                                <Users className="w-3.5 h-3.5" />
                                {subMode === 'unified' ? 'Precio único (cubre perfil + canal)' : 'Precios del Perfil (MXN)'}
                            </p>
                            {subMode === 'unified' && (
                                <p className="text-[11px] text-violet-600 bg-violet-100 rounded-lg px-3 py-2">
                                    💡 Con precio unificado, cualquiera que pague queda suscrito tanto en tu perfil como en tu canal.
                                </p>
                            )}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {([
                                    { label: '1 día', val: subPriceDaily, set: setSubPriceDaily },
                                    { label: '1 semana', val: subPriceWeekly, set: setSubPriceWeekly },
                                    { label: '1 mes', val: subPriceMonthly, set: setSubPriceMonthly },
                                    { label: '6 meses', val: subPriceSixMonths, set: setSubPriceSixMonths },
                                ]).map(({ label, val, set }) => (
                                    <div key={label}>
                                        <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">$</span>
                                            <input
                                                type="number" min="0" step="0.01"
                                                value={val}
                                                onChange={(e) => set(e.target.value)}
                                                placeholder="—"
                                                className="w-full pl-7 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Beneficios para suscriptores del perfil</label>
                                <textarea
                                    value={subBenefits}
                                    onChange={(e) => setSubBenefits(e.target.value)}
                                    rows={3} maxLength={2000}
                                    placeholder={`Ej:\n• Contenido exclusivo\n• Descuentos especiales`}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-violet-200 resize-y min-h-[72px]"
                                />
                                <p className="text-[11px] text-gray-400 mt-1">{subBenefits.length}/2000</p>
                            </div>
                        </div>
                    )}

                    {/* ── Formulario de Canal ── */}
                    {(subMode === 'canal_only' || subMode === 'separate') && (
                        <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-4">
                            <p className="text-xs font-black text-blue-700 uppercase tracking-widest flex items-center gap-1.5">
                                <Tv2 className="w-3.5 h-3.5" /> Precios del Canal (MXN)
                            </p>
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                {([
                                    { label: '1 día', val: canalPriceDaily, set: setCanalPriceDaily },
                                    { label: '1 semana', val: canalPriceWeekly, set: setCanalPriceWeekly },
                                    { label: '1 mes', val: canalPriceMonthly, set: setCanalPriceMonthly },
                                    { label: '6 meses', val: canalPriceSixMonths, set: setCanalPriceSixMonths },
                                ]).map(({ label, val, set }) => (
                                    <div key={label}>
                                        <label className="block text-xs font-semibold text-gray-600 mb-1">{label}</label>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 text-sm font-bold">$</span>
                                            <input
                                                type="number" min="0" step="0.01"
                                                value={val}
                                                onChange={(e) => set(e.target.value)}
                                                placeholder="—"
                                                className="w-full pl-7 pr-3 py-2 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                            <div>
                                <label className="block text-sm font-semibold text-gray-700 mb-1.5">Beneficios para suscriptores del canal</label>
                                <textarea
                                    value={canalBenefits}
                                    onChange={(e) => setCanalBenefits(e.target.value)}
                                    rows={3} maxLength={2000}
                                    placeholder={`Ej:\n• Videos exclusivos de suscriptores\n• Acceso anticipado a nuevo contenido`}
                                    className="w-full px-4 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-200 resize-y min-h-[72px]"
                                />
                                <p className="text-[11px] text-gray-400 mt-1">{canalBenefits.length}/2000</p>
                            </div>
                        </div>
                    )}

                    {/* Retención */}
                    {subMode !== 'none' && (
                        <div className="rounded-xl bg-amber-50 border border-amber-100 px-4 py-3">
                            <div className="flex items-center gap-2 mb-1">
                                <Wallet className="w-4 h-4 text-amber-600" />
                                <p className="text-xs font-bold text-amber-900">Retención de plataforma</p>
                            </div>
                            <p className="text-[11px] text-amber-800 leading-relaxed">
                                Por cada suscripción cobrada, GoPocket retiene <strong>13% + IVA sobre la comisión</strong>.
                                El resto se acredita directamente a tu PocketCash.
                            </p>
                        </div>
                    )}

                    {subError && (
                        <p className="text-xs text-red-600 font-medium bg-red-50 px-3 py-2 rounded-lg border border-red-200">{subError}</p>
                    )}

                    <button
                        type="button"
                        onClick={() => void handleSaveSubscription()}
                        disabled={subSaving}
                        className="inline-flex items-center gap-2 rounded-xl bg-pink-600 hover:bg-pink-700 disabled:opacity-50 text-white font-bold px-5 py-2.5 text-sm transition-colors"
                    >
                        {subSaving ? (
                            <><Loader2 className="w-4 h-4 animate-spin" /> Guardando suscripción...</>
                        ) : subSaved ? (
                            <><CheckCircle className="w-4 h-4" /> ¡Suscripción guardada!</>
                        ) : (
                            <><Sparkles className="w-4 h-4" /> Guardar suscripción</>
                        )}
                    </button>
                </div>
            </div>

            {/* Save button */}
            <button onClick={handleSave} disabled={saving}
                className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-bold px-6 py-3 rounded-xl text-sm transition-colors disabled:opacity-50">
                {saved ? <><CheckCircle className="w-4 h-4" /> Guardado</> : saving ? 'Guardando...' : <><Save className="w-4 h-4" /> Guardar todos los cambios</>}
            </button>
        </div>
    );
}
