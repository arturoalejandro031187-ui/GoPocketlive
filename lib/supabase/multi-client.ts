import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabase as browserAuthClient } from './client';
import { sanitizeSupabaseServiceRoleKey } from './service-key';

/**
 * GoPocket Multi-Project Client Architecture.
 * Permite manejar la comunicación híbrida entre proyectos para lograr un login compartido
 * pero con bases de datos de dominio (Live, Wallet/Auth) aisladas.
 *
 * IMPORTANTE: el cliente de Auth del navegador debe ser el MISMO que en `lib/supabase/client.ts`
 * (`@supabase/ssr` createBrowserClient, cookies + middleware). Si no, el login en /login y
 * /auth/callback no comparte sesión con /live/[id] → "Acceso restringido" tras Google OAuth.
 *
 * Si URL y anon del "Live" resuelven al mismo proyecto que Auth, reutilizamos el MISMO singleton
 * `browserAuthClient`. Un segundo createClient con persistSession:false nunca cargaba el JWT del
 * usuario → PostgREST devolvía "invalid JWT ... invalid number of segments" al consultar live_*.
 */

const normalizeUrl = (u?: string) => (u || '').trim();

// 1) CLIENTE AUTH (PRINCIPAL) — singleton compartido con login, callback, etc.
const authUrl = normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
const authKey = normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

// 2) CLIENTE LIVE (NUEVO/STANDALONE)
const liveUrl = normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE);
const liveKey = normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE);

const resolvedLiveUrl = liveUrl || authUrl;
const resolvedLiveKey = liveKey || authKey;

/** Mismo proyecto Supabase que Auth: una sola instancia con sesión compartida. */
const useSharedAuthClientForLive =
    Boolean(authUrl && authKey) && resolvedLiveUrl === authUrl && resolvedLiveKey === authKey;

// Helper: segundo proyecto Live real (URL o clave distinta a Auth)
function createLiveDataClient(url: string, key: string): SupabaseClient {
    return createClient(url, key, {
        auth: {
            persistSession: false,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            storageKey: 'sb-live-data-token',
        },
        global: {
            headers: { 'x-client-info': 'gopocket-live@1.0.0' },
        },
    });
}

/**
 * Cliente de Autenticación Central (GoPocket principal).
 * Misma instancia que `@/lib/supabase/client` para que getSession() vea el login.
 */
export const supabaseAuth = browserAuthClient;

/**
 * Cliente para tablas live_* . Si Live no es un proyecto aparte, es el mismo que `supabase` (sesión JWT incluida).
 */
export const supabaseLive: SupabaseClient = useSharedAuthClientForLive
    ? browserAuthClient
    : createLiveDataClient(resolvedLiveUrl, resolvedLiveKey);

/**
 * Cliente Admin Central (para queries servidor de tablas en la BD origen como admin_users, profiles)
 */
export function supabaseAdminAuth() {
    /** 
     * Misma URL que el navegador (emisión del JWT); SUPABASE_URL mal copiado en Vercel rompía getUser en API. 
     * Priorizamos authUrl (basado en NEXT_PUBLIC_SUPABASE_URL) para coincidir con el emisor del token.
     */
    const rawUrl = authUrl || normalizeUrl(process.env.SUPABASE_URL);
    const rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (process.env.NODE_ENV === 'production') {
        console.log('[supabaseAdminAuth] URL used for validation:', rawUrl?.split('.')[0] + '... (matches browser:', rawUrl === authUrl, ')');
    }

    if (!rawUrl || !rawKey) {
        throw new Error('Missing Supabase Auth Admin variables (NEXT_PUBLIC_SUPABASE_URL or SUPABASE_URL + SERVICE_ROLE_KEY)');
    }

    const serviceKey = sanitizeSupabaseServiceRoleKey(rawKey, 'supabaseAdminAuth');
    return createClient(rawUrl, serviceKey, {
        auth: { persistSession: false, autoRefreshToken: false }
    });
}


/**
 * Cliente Admin para Live Standalone.
 * Si SUPABASE_URL_LIVE (o NEXT_PUBLIC_SUPABASE_URL_LIVE) apunta a otro proyecto que el principal,
 * exige SUPABASE_SERVICE_ROLE_KEY_LIVE — la service_role del proyecto Auth no valida en PostgREST de Live.
 */
export function supabaseAdminLive() {
    const mainUrl =
        normalizeUrl(process.env.SUPABASE_URL) || normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL);
    const liveExplicit =
        normalizeUrl(process.env.SUPABASE_URL_LIVE) ||
        normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE);

    const rawUrl =
        liveExplicit ||
        mainUrl ||
        normalizeUrl(process.env.NEXT_PUBLIC_SUPABASE_URL) ||
        normalizeUrl(process.env.SUPABASE_URL);

    const usingSeparateLiveProject =
        Boolean(liveExplicit) && Boolean(mainUrl) && liveExplicit !== mainUrl;

    let rawKey: string | undefined;
    if (usingSeparateLiveProject) {
        rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE;
        if (!rawKey?.trim()) {
            throw new Error(
                'SUPABASE_URL_LIVE apunta a otro proyecto pero falta SUPABASE_SERVICE_ROLE_KEY_LIVE. ' +
                    'La service_role del proyecto principal no es válida en la API del proyecto Live.'
            );
        }
    } else {
        rawKey = process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE || process.env.SUPABASE_SERVICE_ROLE_KEY;
    }

    if (!rawUrl) {
        throw new Error('Missing Supabase Live Admin URL (SUPABASE_URL_LIVE or NEXT_PUBLIC_SUPABASE_URL)');
    }

    const serviceKey = sanitizeSupabaseServiceRoleKey(rawKey, 'supabaseAdminLive');
    if (!serviceKey) {
        throw new Error('Missing Supabase Live Admin variables (SUPABASE_SERVICE_ROLE_KEY_LIVE or SUPABASE_SERVICE_ROLE_KEY)');
    }

    return createClient(rawUrl, serviceKey, {
        auth: {
            persistSession: false,
            autoRefreshToken: false,
        },
    });
}

/**
 * Lectura/escritura server-side de tablas de Live (sesiones, chat, regalos, monederos del proyecto Live).
 * Usa `SUPABASE_URL_LIVE` + `SUPABASE_SERVICE_ROLE_KEY_LIVE` cuando existen; si no, el mismo proyecto que Auth (mono-DB).
 */
export function supabaseLiveDataAdmin() {
    return supabaseAdminLive();
}

// Retro-compatibilidad para el resto de la app
export const supabase = browserAuthClient;
