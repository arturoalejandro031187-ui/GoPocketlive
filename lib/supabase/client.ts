import { createBrowserClient, type SupabaseClient } from '@supabase/ssr';
import { normalizeSupabaseUrl } from './normalize-url';

// IMPORTANT: Use STATIC process.env references — webpack only inlines static access.
// process.env[variable] (dynamic) does NOT get replaced at build time!
const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const rawKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

const supabaseUrl = normalizeSupabaseUrl(rawUrl);
const supabaseAnonKey = rawKey;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

function createAuthBrowserClient(url: string, anonKey: string): SupabaseClient {
  return createBrowserClient(url, anonKey, {
    global: {
      headers: {
        'x-client-info': 'pocket-app@1.0.0',
      },
    },
  });
}

export const supabase = isSupabaseConfigured
  ? createAuthBrowserClient(supabaseUrl, supabaseAnonKey)
  : createAuthBrowserClient('https://invalid.supabase.co', 'missing-next-public-supabase-key');

/** Anon hacia proyecto Live (sesiones en standalone). Si es el mismo proyecto que Auth, mismo cliente (sesión JWT). */
const livePublicUrl = normalizeSupabaseUrl((process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE || '').trim());
const livePublicKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE || '').trim();
const resolvedLivePubUrl = livePublicUrl || supabaseUrl;
const resolvedLivePubKey = livePublicKey || supabaseAnonKey;
const liveIsSeparateProject =
  Boolean(livePublicUrl && livePublicKey) &&
  (resolvedLivePubUrl !== supabaseUrl || resolvedLivePubKey !== supabaseAnonKey);

/**
 * Segundo cliente solo cuando Live es otro proyecto Supabase.
 * `isSingleton: false` evita colisionar con el singleton de Auth; cookies/storage por ref de proyecto.
 */
export const supabaseLiveBrowser = liveIsSeparateProject
  ? createBrowserClient(resolvedLivePubUrl, resolvedLivePubKey, {
      isSingleton: false,
      global: {
        headers: {
          'x-client-info': 'gopocket-live-data@1.0.0',
        },
      },
    })
  : supabase;
