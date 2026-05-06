// Middleware de autenticación reutilizable

import { NextRequest } from 'next/server';
import crypto from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { UnauthorizedError, ForbiddenError } from '@/lib/utils/errors';
import { resolvePlatformAdminAccess, hasStaffMenuKey } from '@/lib/admin/resolveAdminAccess';

function getBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization') || '';
  const match = auth.match(/^Bearer\s+(.+)$/i);
  const raw = match?.[1]?.trim() ?? null;
  if (!raw || raw === 'undefined' || raw === 'null') return null;
  return raw;
}

export interface AuthResult {
  userId: string;
  effectiveUserId: string;
  impersonating: boolean;
  impersonatedUserId: string | null;
  admin: ReturnType<typeof supabaseAdmin>;
}

function getImpersonationSecret(): string {
  const fromEnv = process.env.IMPERSONATION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
  if (!fromEnv) {
    throw new Error('Missing IMPERSONATION_SECRET or SUPABASE_SERVICE_ROLE_KEY');
  }
  return fromEnv;
}

function verifyImpersonationCookie(raw: string | undefined, adminId: string) {
  if (!raw) return null;
  const parts = raw.split('.');
  if (parts.length !== 2) return null;
  const [payloadB64, signature] = parts;
  try {
    const secret = getImpersonationSecret();
    const expected = crypto
      .createHmac('sha256', secret)
      .update(payloadB64)
      .digest('base64url');
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
      return null;
    }
    const json = Buffer.from(payloadB64, 'base64url').toString('utf8');
    const payload = JSON.parse(json) as {
      adminId: string;
      targetUserId: string;
      exp: number;
    };
    if (payload.adminId !== adminId) return null;
    if (!payload.targetUserId) return null;
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp <= now) return null;
    return payload;
  } catch {
    return null;
  }
}

/**
 * Requerir autenticación básica (usuario logueado)
 */
export async function requireAuth(req: NextRequest): Promise<AuthResult> {
  const token = getBearerToken(req);
  if (!token) {
    throw new UnauthorizedError('Missing Authorization Bearer token');
  }

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const supabaseAnon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnon) {
    throw new Error('Supabase env vars missing on server');
  }

  const supabase = createClient(supabaseUrl, supabaseAnon, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);

  if (userErr || !userData.user) {
    throw new UnauthorizedError(userErr?.message || 'Invalid token');
  }

  const userId = userData.user.id;
  const cookie = req.cookies.get('gp_impersonation')?.value;
  const decoded = verifyImpersonationCookie(cookie, userId);
  const effectiveUserId = decoded?.targetUserId || userId;

  return {
    userId,
    effectiveUserId,
    impersonating: Boolean(decoded),
    impersonatedUserId: decoded?.targetUserId || null,
    admin: supabaseAdmin(),
  };
}

/**
 * Misma lógica que requireAuth (JWT + impersonación), pero sin lanzar si no hay token o es inválido.
 */
export async function tryRequireAuth(req: NextRequest): Promise<AuthResult | null> {
  const token = getBearerToken(req);
  if (!token) return null;

  const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '').trim();
  const supabaseAnon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();

  if (!supabaseUrl || !supabaseAnon) {
    return null;
  }

  const supabase = createClient(supabaseUrl, supabaseAnon, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });

  const { data: userData, error: userErr } = await supabase.auth.getUser(token);

  if (userErr || !userData.user) {
    return null;
  }

  const userId = userData.user.id;
  const cookie = req.cookies.get('gp_impersonation')?.value;
  const decoded = verifyImpersonationCookie(cookie, userId);
  const effectiveUserId = decoded?.targetUserId || userId;

  return {
    userId,
    effectiveUserId,
    impersonating: Boolean(decoded),
    impersonatedUserId: decoded?.targetUserId || null,
    admin: supabaseAdmin(),
  };
}

/**
 * Requerir autenticación de administrador
 */
export async function requireAdmin(req: NextRequest): Promise<AuthResult> {
  const auth = await requireAuth(req);
  const admin = supabaseAdmin();

  const { data: row, error } = await admin
    .from('admin_users')
    .select('user_id')
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Error verificando admin: ${error.message}`);
  }

  if (!row) {
    throw new ForbiddenError('No autorizado (admin requerido)');
  }

  return auth;
}

/**
 * Admin para rutas cuyo `admin_users` vive en el proyecto Supabase Live (standalone).
 * El JWT sigue validándose contra GoPocket principal (mismo `user_id`).
 */
export async function requireAdminLive(req: NextRequest): Promise<AuthResult> {
  const auth = await requireAuth(req);
  const adminLive = supabaseAdminLive();

  const { data: row, error } = await adminLive
    .from('admin_users')
    .select('user_id')
    .eq('user_id', auth.userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Error verificando admin (Live): ${error.message}`);
  }

  if (!row) {
    throw new ForbiddenError('No autorizado (admin Live requerido)');
  }

  return auth;
}

/**
 * Admin para operaciones sobre datos Live: acepta admin central, admin_users en Live,
 * `profiles.is_admin`, administrador global (`live_administrators` / env), o permiso de empleado
 * (`live_staff_menu_permissions`) cuando se pasa `staffMenuKey`.
 */
export async function requireAdminForLiveData(
  req: NextRequest,
  opts?: { staffMenuKey?: string },
): Promise<AuthResult> {
  const auth = await requireAuth(req);
  const live = supabaseAdminLive();

  const { data: prof } = await live.from('profiles').select('is_admin').eq('id', auth.userId).maybeSingle();
  if (prof?.is_admin) return auth;

  const { data: rowLive } = await live.from('admin_users').select('user_id').eq('user_id', auth.userId).maybeSingle();
  if (rowLive) return auth;

  try {
    const { data: rowCentral } = await supabaseAdmin()
      .from('admin_users')
      .select('user_id')
      .eq('user_id', auth.userId)
      .maybeSingle();
    if (rowCentral) return auth;
  } catch {
    /* noop */
  }

  const access = await resolvePlatformAdminAccess(auth.userId, live);
  if (access.isGlobalAdmin) return auth;

  const key = opts?.staffMenuKey?.trim();
  if (key && hasStaffMenuKey(access, key)) return auth;

  throw new ForbiddenError('No autorizado (administrador requerido)');
}
