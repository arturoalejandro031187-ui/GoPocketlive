import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminAuth, supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

import {
    FULL_NAME_MAX,
    NAME_FIELD_MAX,
    NICKNAME_CHANGE_COOLDOWN_MS,
    normalizeNicknameForStorage,
    sanitizePersonName,
    validateNicknameFormat,
    validatePersonNamePart,
    isNicknameAvailable,
    isTrivialRepeatedString,
} from '@/lib/social/profileValidation';
import { mergeLiveAuthProfiles } from '@/lib/creator/mergeProfileRows';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ensureUserProfilesInAuthAndLive } from '@/lib/profile/ensureUserProfiles';
import { fireAndForgetRewardsProfileComplete } from '@/lib/rewards/sync';

function safeJsonForSupabaseErr(err: unknown): string {
    try {
        if (err == null || typeof err !== 'object') return '';
        const s = JSON.stringify(err);
        return s.length > 8000 ? `${s.slice(0, 8000)}…` : s;
    } catch {
        return '';
    }
}

/** PostgREST: message/details/hint/code + JSON del objeto (PGRST204 a veces llega repartido). */
function supabaseCombinedErrorMessage(err: unknown): string {
    if (err == null) return '';
    if (typeof err === 'string') return err;
    if (typeof err !== 'object') return String(err);
    const e = err as Record<string, unknown>;
    const base = [e.message, e.details, e.hint, e.code]
        .filter((x) => x != null && String(x).trim() !== '')
        .map(String)
        .join(' ');
    const extra = safeJsonForSupabaseErr(err);
    if (!extra) return base;
    return `${base} ${extra}`.trim();
}

function schemaRejectsNicknameChangedAt(err: unknown) {
    const message = supabaseCombinedErrorMessage(err);
    if (!message) return false;
    return /nickname_changed_at/i.test(message) && /schema cache|does not exist|could not find/i.test(message);
}

/** Auth/Live a veces va por otro proyecto Supabase sin migración de `avatar_ring_color`. */
function schemaRejectsAvatarRingColumn(err: unknown) {
    const m = supabaseCombinedErrorMessage(err).toLowerCase();
    if (!/avatar_ring_color/.test(m)) return false;
    return (
        /schema cache|could not find|does not exist|unknown column|column|pgrst|relation|profiles|pgrst204/.test(m)
    );
}

/** Auth/Live a veces va sin migración de `address_postal_code`. */
function schemaRejectsAddressPostalCodeColumn(err: unknown) {
    const m = supabaseCombinedErrorMessage(err).toLowerCase();
    if (!/address_postal_code/.test(m)) return false;
    return (
        /schema cache|could not find|does not exist|unknown column|column|pgrst|relation|profiles|pgrst204/.test(m)
    );
}

/** Migración pendiente de columnas de suscripción en `profiles`. */
function schemaRejectsSubscriptionColumns(err: unknown) {
    const m = supabaseCombinedErrorMessage(err).toLowerCase();
    if (!/subscription_enabled|subscription_benefits|subscription_price/.test(m)) return false;
    return (
        /schema cache|could not find|does not exist|unknown column|column|pgrst|relation|profiles|pgrst204/.test(m)
    );
}

/** Reintenta upsert quitando columnas que esta instancia de PostgREST aún no expone (migración pendiente o cache). */
async function upsertProfileWithSchemaFallback(
    admin: ReturnType<typeof supabaseAdminAuth>,
    initial: Record<string, unknown>,
): Promise<{ error: { message?: string } | null }> {
    let row: Record<string, unknown> = { ...initial };
    let res = await admin.from('profiles').upsert(row);
    for (let i = 0; i < 8 && res.error; i++) {
        const err = res.error;
        if (schemaRejectsSubscriptionColumns(err)) {
            console.warn('[api/profile] profiles sin columnas de suscripción — ejecuta el SQL de migración en Supabase.');
            row = withoutSubscriptionFields(row);
        } else if (schemaRejectsAvatarRingColumn(err)) {
            row = withoutAvatarRingColor(row);
        } else if (schemaRejectsNicknameChangedAt(err)) {
            row = withoutNicknameChangedAt(row);
        } else if (schemaRejectsAddressPostalCodeColumn(err)) {
            row = withoutAddressPostalCode(row);
        } else {
            break;
        }
        res = await admin.from('profiles').upsert(row);
    }
    return res;
}

function withoutAvatarRingColor(p: Record<string, unknown>) {
    const { avatar_ring_color: _drop, ...rest } = p;
    return rest;
}

function withoutAddressPostalCode(p: Record<string, unknown>) {
    const { address_postal_code: _drop, ...rest } = p;
    return rest;
}

function withoutNicknameChangedAt(p: Record<string, unknown>) {
    const { nickname_changed_at: _drop, ...rest } = p;
    return rest;
}

function withoutSubscriptionFields(p: Record<string, unknown>) {
    const {
        subscription_enabled: _a,
        subscription_benefits: _b,
        subscription_price_daily: _c,
        subscription_price_weekly: _d,
        subscription_price_monthly: _e,
        subscription_price_six_months: _f,
        ...rest
    } = p;
    return rest;
}

// ═══════════════════════════════════════════════════════════════════════════════
// Profile API — GET/PUT profile including banking data (bypasses RLS)
// ═══════════════════════════════════════════════════════════════════════════════

async function getUser(req: NextRequest) {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return null;
    const { data: { user } } = await supabaseAdminAuth().auth.getUser(token);
    return user;
}

export async function GET(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

            const authAdmin = supabaseAdminAuth();
            const liveAdmin = supabaseAdminLive();

            const [{ data: authData }, { data: liveData }] = await Promise.all([
                authAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
                liveAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            ]);

            // Auth encima de Live, pero sin pisar con null/"" lo que sí existe en el otro proyecto.
            const profile = mergeLiveAuthProfiles(liveData as Record<string, unknown>, authData as Record<string, unknown>);
            if (profile.official_store_name && !profile.store_name) {
                profile.store_name = profile.official_store_name;
            }

            return NextResponse.json({ profile });
    } catch (e: unknown) {
        const msg = supabaseCombinedErrorMessage(e) || (e instanceof Error ? e.message : '') || 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

export async function PUT(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const body = await req.json();
        const authAdmin = supabaseAdminAuth();
        const liveAdmin = supabaseAdminLive();

        const [{ data: current }, { data: liveData }] = await Promise.all([
            authAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            liveAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        ]);

        const fnBody = validatePersonNamePart(body.first_name ?? '', 'El nombre');
        if (!fnBody.ok) return NextResponse.json({ error: fnBody.error }, { status: 400 });
        const lnBody = validatePersonNamePart(body.last_name ?? '', 'Los apellidos');
        if (!lnBody.ok) return NextResponse.json({ error: lnBody.error }, { status: 400 });

        const fnValue = fnBody.value;
        const lnValue = lnBody.value;
        const lnParts = lnValue.split(/\s+/).filter(Boolean);
        if (lnParts.length > 0 && lnParts.length < 2) {
            return NextResponse.json({ error: 'Debes incluir apellido paterno y materno.' }, { status: 400 });
        }

        let fullName = sanitizePersonName(body.full_name, FULL_NAME_MAX);
        if (fnValue || lnValue) {
            fullName = `${fnValue} ${lnValue}`.trim();
        }
        if (!fullName && (body.first_name != null || body.last_name != null)) {
            fullName = `${fnValue} ${lnValue}`.trim();
        }
        if (fullName.length > FULL_NAME_MAX) {
            fullName = fullName.slice(0, FULL_NAME_MAX);
        }
        if (fullName.length > 0 && isTrivialRepeatedString(fullName.replace(/\s/g, ''), 16)) {
            return NextResponse.json(
                { error: 'El nombre completo no puede ser casi todo el mismo carácter.' },
                { status: 400 }
            );
        }

        const rawNickInput =
            body.nickname !== undefined && body.nickname !== null
                ? String(body.nickname)
                : String((current?.nickname as string | null | undefined) || '');
        const nextNickname = normalizeNicknameForStorage(rawNickInput);

        if (!nextNickname) {
            return NextResponse.json(
                {
                    error:
                        'El apodo es obligatorio (3–32 caracteres, letras, números o _). Dos personas pueden tener el mismo nombre; el apodo no se repite.',
                },
                { status: 400 }
            );
        }
        const nickCheck = validateNicknameFormat(nextNickname);
        if (!nickCheck.ok) {
            return NextResponse.json({ error: nickCheck.error }, { status: 400 });
        }
        const currentNickNorm = normalizeNicknameForStorage((current?.nickname as string | null) || '');
        const nickChanging = nextNickname !== currentNickNorm;

        if (nickChanging) {
            const lastAt = current?.nickname_changed_at ? new Date(String(current.nickname_changed_at)).getTime() : NaN;
            if (Number.isFinite(lastAt)) {
                const waitMs = NICKNAME_CHANGE_COOLDOWN_MS - (Date.now() - lastAt);
                if (waitMs > 0) {
                    const days = Math.ceil(waitMs / (24 * 60 * 60 * 1000));
                    return NextResponse.json(
                        {
                            error: `Solo puedes cambiar el apodo una vez cada 15 días. Vuelve a intentar en aproximadamente ${days} día(s).`,
                            nickname_cooldown_ms: waitMs,
                        },
                        { status: 429 }
                    );
                }
            }
        }

        const available = await isNicknameAvailable(authAdmin, nextNickname, user.id);
        if (!available) {
            return NextResponse.json(
                { error: 'Ese apodo ya está en uso. Elige otro (el nombre completo sí puede repetirse entre usuarios distintos).' },
                { status: 409 }
            );
        }

        const { data: curIne } = await authAdmin
            .from('profiles')
            .select('ine_front_url, ine_back_url')
            .eq('id', user.id)
            .maybeSingle();

        function nextIneUrl(raw: unknown, prev: string | null | undefined): string | null {
            if (raw === undefined) return prev ?? null;
            if (raw === null || raw === '') return null;
            if (typeof raw !== 'string' || !/^https?:\/\//i.test(raw.trim())) return prev ?? null;
            return raw.trim().slice(0, 2000);
        }

        // ── Suscripciones de perfil personal (Protección contra sobrescritura) ──
        // Solo actualizamos si vienen en el body (no son undefined).
        // Si no vienen, intentamos mantener lo que ya hay en Live (si se cargó).
        const subEnabled = body.subscription_enabled !== undefined 
            ? Boolean(body.subscription_enabled) 
            : (liveData as any)?.subscription_enabled;

        const subBenefits = body.subscription_benefits !== undefined
            ? (sanitizePersonName(body.subscription_benefits, 2000) || null)
            : (liveData as any)?.subscription_benefits;

        function getSubPrice(bodyVal: any, liveVal: any) {
            if (bodyVal === undefined) return liveVal;
            if (bodyVal === null || bodyVal === '') return null;
            return Number(bodyVal) || null;
        }

        const payload: Record<string, unknown> = {
            id: user.id,
            full_name: fullName || null,
            first_name: fnValue || null,
            last_name: lnValue || null,
            birth_date: body.birth_date || null,
            gender: body.gender,
            marital_status: body.marital_status,
            current_job: sanitizePersonName(body.current_job, 120) || null,

            address_postal_code: sanitizePersonName(body.address_postal_code, 8) || null,
            address_street: sanitizePersonName(body.address_street, 200) || null,
            address_number: sanitizePersonName(body.address_number, 40) || null,
            address_neighborhood: sanitizePersonName(body.address_neighborhood, 120) || null,
            address_references: sanitizePersonName(body.address_references, 500) || null,
            address_cross_streets: sanitizePersonName(body.address_cross_streets, 200) || null,
            address_state: sanitizePersonName(body.address_state, 80) || null,
            address_city: sanitizePersonName(body.address_city, 120) || null,
            google_maps_url: sanitizePersonName(body.google_maps_url, 500) || null,
            show_location_publicly: body.show_location_publicly ?? (current as any)?.show_location_publicly ?? false,

            social_tiktok: sanitizePersonName(body.social_tiktok, 300) || null,
            social_facebook: sanitizePersonName(body.social_facebook, 300) || null,
            social_instagram: sanitizePersonName(body.social_instagram, 300) || null,
            social_threads: sanitizePersonName(body.social_threads, 300) || null,
            social_x: sanitizePersonName(body.social_x, 300) || null,

            nickname: nextNickname,
            official_store_name: sanitizePersonName(body.store_name, 120) || null,
            store_name: sanitizePersonName(body.store_name, 120) || null,
            phone: sanitizePersonName(body.phone, 30) || null,
            bio: sanitizePersonName(body.bio, 5000) || null,
            bank_name: sanitizePersonName(body.bank_name, 80) || null,
            clabe: sanitizePersonName(body.clabe, 20) || null,
            bank_holder_name: sanitizePersonName(body.bank_holder_name, 120) || null,
            rfc: sanitizePersonName(body.rfc, 20) || null,
            ine_front_url: nextIneUrl(body.ine_front_url, (curIne as any)?.ine_front_url),
            ine_back_url: nextIneUrl(body.ine_back_url, (curIne as any)?.ine_back_url),
            avatar_ring_color: normalizeAvatarRingColor(
                body.avatar_ring_color !== undefined && body.avatar_ring_color !== null
                    ? body.avatar_ring_color
                    : (current as { avatar_ring_color?: string } | null)?.avatar_ring_color
            ),

            subscription_enabled: subEnabled ?? false,
            subscription_benefits: subBenefits ?? null,
            subscription_price_daily: getSubPrice(body.subscription_price_daily, (liveData as any)?.subscription_price_daily),
            subscription_price_weekly: getSubPrice(body.subscription_price_weekly, (liveData as any)?.subscription_price_weekly),
            subscription_price_monthly: getSubPrice(body.subscription_price_monthly, (liveData as any)?.subscription_price_monthly),
            subscription_price_six_months: getSubPrice(body.subscription_price_six_months, (liveData as any)?.subscription_price_six_months),

            updated_at: new Date().toISOString(),
        };

        if (!payload.phone || String(payload.phone).trim().length < 8) {
            return NextResponse.json({ error: 'El teléfono es obligatorio.' }, { status: 400 });
        }

        if (nickChanging) {
            payload.nickname_changed_at = new Date().toISOString();
        } else if (current?.nickname_changed_at != null && String(current.nickname_changed_at).trim() !== '') {
            payload.nickname_changed_at = current.nickname_changed_at;
        }

        // Auth no tiene (aún) columnas de suscripción — se guardan SOLO en Live para evitar
        // que el upsert de Auth sobreescriba con NULL lo que Live ya tiene.
        const {
            subscription_enabled: _se,
            subscription_benefits: _sb,
            subscription_price_daily: _spd,
            subscription_price_weekly: _spw,
            subscription_price_monthly: _spm,
            subscription_price_six_months: _sps,
            ...authPayload
        } = payload;

        const authUpsert = await upsertProfileWithSchemaFallback(authAdmin, authPayload);
        if (authUpsert.error) throw authUpsert.error;

        // Live es el hogar de suscripciones — siempre recibe el payload completo.
        const liveUpsert = await upsertProfileWithSchemaFallback(liveAdmin, payload);
        if (liveUpsert.error) {
            console.warn(
                '[api/profile] live mirror warning:',
                supabaseCombinedErrorMessage(liveUpsert.error) || liveUpsert.error.message,
            );
        }

        const [{ data: authFresh }, { data: liveFresh }] = await Promise.all([
            authAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
            liveAdmin.from('profiles').select('*').eq('id', user.id).maybeSingle(),
        ]);
        const mergedProfile = mergeLiveAuthProfiles(
            liveFresh as Record<string, unknown>,
            authFresh as Record<string, unknown>
        );

        fireAndForgetRewardsProfileComplete(user.id);

        return NextResponse.json({
            ok: true,
            live_mirror_ok: !liveUpsert.error,
            profile: mergedProfile,
        });
    } catch (e: unknown) {
        const msg = supabaseCombinedErrorMessage(e) || (e instanceof Error ? e.message : '') || 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}

/** Solo color del anillo del avatar (guardado independiente del resto del perfil) */
export async function PATCH(req: NextRequest) {
    try {
        const user = await getUser(req);
        if (!user) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const ensured = await ensureUserProfilesInAuthAndLive(user);
        if (!ensured.ok) {
            return NextResponse.json({ error: ensured.error }, { status: 503 });
        }

        const body = await req.json().catch(() => ({}));
        const color = normalizeAvatarRingColor(body.avatar_ring_color);
        const updated_at = new Date().toISOString();

        const authAdmin = supabaseAdminAuth();
        const liveAdmin = supabaseAdminLive();

        const updatePayload = { avatar_ring_color: color, updated_at };

        let authMirrorOk = true;
        const authUp = await authAdmin.from('profiles').update(updatePayload).eq('id', user.id);
        if (authUp.error) {
            if (schemaRejectsAvatarRingColumn(authUp.error)) {
                authMirrorOk = false;
                console.warn('[api/profile PATCH] Auth sin columna avatar_ring_color; se guarda solo en Live:', supabaseCombinedErrorMessage(authUp.error));
            } else {
                throw authUp.error;
            }
        }

        const liveUp = await liveAdmin.from('profiles').update(updatePayload).eq('id', user.id);
        if (liveUp.error) {
            if (schemaRejectsAvatarRingColumn(liveUp.error)) {
                return NextResponse.json(
                    {
                        error:
                            'Ninguna base de datos acepta avatar_ring_color. Ejecuta la migración SQL en el proyecto Supabase que usa SUPABASE_URL y/o SUPABASE_URL_LIVE en Vercel.',
                    },
                    { status: 503 }
                );
            }
            console.warn('[api/profile PATCH] live:', liveUp.error.message);
        }

        return NextResponse.json({
            ok: true,
            avatar_ring_color: color,
            live_mirror_ok: !liveUp.error,
            auth_mirror_ok: authMirrorOk,
        });
    } catch (e: unknown) {
        const msg = supabaseCombinedErrorMessage(e) || (e instanceof Error ? e.message : '') || 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
