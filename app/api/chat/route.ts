import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { insertLiveChatMessage } from '@/lib/live/chat-messages-insert';
import {
    isMissingChatModerationColumnsError,
    LIVE_CHAT_SELECT_BASE,
    LIVE_CHAT_SELECT_WITH_MODERATION,
} from '@/lib/live/liveChatMessagesColumns';

export const dynamic = 'force-dynamic';
const PODCAST_SHOUTOUT_PREFIX = '__POCKET_SHOUTOUT__|';

// ─── Moderación de contenido ──────────────────────────────────────────────────
function moderateMessage(text: string): { blocked: boolean; reason?: string } {
    const lower = text.toLowerCase().replace(/\s+/g, ' ');

    // Teléfonos: 10+ dígitos, formatos MX/intl, con o sin separadores
    const phonePatterns = [
        /\b\d{10,15}\b/,                          // 10-15 dígitos seguidos
        /\b\d{2,4}[\s.-]\d{3,4}[\s.-]\d{3,4}\b/, // formato con separadores
        /\+?\d{1,3}[\s.-]?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}/, // internacional
        /\btel[eé]?f?o?n?o?\s*:?\s*\d/i,          // "telefono: ..."
        /\bcel(ular)?\s*:?\s*\d/i,                 // "cel: ..."
        /\bwhats\s*a?p{1,2}\s*:?\s*\d/i,           // "whatsapp: ..."
        /\bl[aá]m[ae]\s*(al|me)\s*\d/i,            // "llama al ..."
        /\bm[aá]rc[ae]\s*(al|me)\s*\d/i,           // "marca al ..."
    ];
    for (const p of phonePatterns) {
        if (p.test(text)) return { blocked: true, reason: 'No se permiten números de teléfono en el chat' };
    }

    // Emails
    if (/[a-zA-Z0-9._+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/i.test(text)) {
        return { blocked: true, reason: 'No se permiten direcciones de email en el chat' };
    }

    // URLs y links externos
    const linkPatterns = [
        /https?:\/\//i,
        /www\./i,
        /\b[a-z0-9-]+\.(com|mx|net|org|io|co|info|biz|shop|store|link|me|tv|app|dev|xyz|online|site|website|club)\b/i,
    ];
    for (const p of linkPatterns) {
        // Permitir gopocket.com.mx
        const cleaned = text.replace(/gopocket\.com\.mx/gi, '');
        if (p.test(cleaned)) return { blocked: true, reason: 'No se permiten links externos en el chat' };
    }

    // Redes sociales / contacto
    const socialPatterns = [
        /\b(whats\s*a?p{1,2}|telegram|signal|wsp|wa\.me)\b/i,
        /\b(instagram|facebook|twitter|tiktok|snap\s*chat)\s*:?\s*@?[a-z0-9]/i,
        /\b@[a-z0-9_.]{3,}/i, // @usuario
        /\bagnr[ée]?ga\s*me\b/i, // "agregame"
        /\bescr[ií]be\s*me\s*(por|al)\b/i, // "escribeme por/al"
        /\bcont[aá]cta\s*me\b/i, // "contactame"
    ];
    for (const p of socialPatterns) {
        if (p.test(text)) return { blocked: true, reason: 'No se permiten datos de contacto ni redes sociales en el chat' };
    }

    return { blocked: false };
}

async function getOptionalEffectiveUserId(req: NextRequest): Promise<string | null> {
    try {
        const a = await requireAuth(req);
        return a.effectiveUserId;
    } catch {
        return null;
    }
}

// GET: Obtener mensajes del chat con perfiles (sin FK join para evitar errores de schema cache)
export async function GET(req: NextRequest) {
    try {
        const url = new URL(req.url);
        const sessionId = url.searchParams.get('session_id');
        const includeSystem = url.searchParams.get('include_system') === '1';

        if (!sessionId) {
            return NextResponse.json({ error: 'session_id requerido' }, { status: 400 });
        }

        const admin = supabaseLiveDataAdmin();

        // 1. Mensajes (columnas de moderación opcionales hasta aplicar migración en Live DB)
        let rawMessages: any[] | null = null;
        let selErr: { message: string } | null = null;
        const q = () =>
            admin
                .from('live_chat_messages')
                .select(LIVE_CHAT_SELECT_WITH_MODERATION)
                .eq('session_id', sessionId)
                .order('created_at', { ascending: true })
                .limit(200);
        let res = await q();
        rawMessages = res.data;
        selErr = res.error;
        if (selErr && isMissingChatModerationColumnsError(selErr.message)) {
            res = await admin
                .from('live_chat_messages')
                .select(LIVE_CHAT_SELECT_BASE)
                .eq('session_id', sessionId)
                .order('created_at', { ascending: true })
                .limit(200);
            rawMessages = res.data;
            selErr = res.error;
        }
        const error = selErr;

        if (error) return NextResponse.json({ error: error.message }, { status: 500 });
        if (!rawMessages || rawMessages.length === 0) return NextResponse.json({ messages: [] });

        let messages = rawMessages.map((m: any) => ({
            ...m,
            message: m.message ?? m.content ?? '',
        }));

        const viewerId = await getOptionalEffectiveUserId(req);
        let canSeeHidden = false;
        if (viewerId) {
            const { data: sess } = await admin
                .from('live_sessions')
                .select('host_id')
                .eq('id', sessionId)
                .maybeSingle();
            if (sess?.host_id === viewerId) canSeeHidden = true;
            else {
                const { data: prof } = await admin
                    .from('profiles')
                    .select('is_admin')
                    .eq('id', viewerId)
                    .maybeSingle();
                if (prof?.is_admin) canSeeHidden = true;
            }
        }

        messages = messages.filter((m: any) => {
            if (m.deleted_at) return false;
            if (!canSeeHidden && m.is_hidden) return false;
            return true;
        });

        if (messages.length === 0) return NextResponse.json({ messages: [] });

        // 2. Obtener perfiles de los usuarios y perfiles de negocio únicos
        const userIds = [...new Set(messages.map(m => m.user_id).filter(Boolean))];
        const businessProfileIds = [...new Set(messages.map(m => m.business_profile_id).filter(Boolean))];

        const { data: profiles } = await admin
            .from('profiles')
            .select('id, full_name, nickname, avatar_url')
            .in('id', userIds);

        let businessProfiles: any[] = [];
        if (businessProfileIds.length > 0) {
            const { data: bProfiles } = await admin
                .from('business_profiles')
                .select('id, name, avatar_url, handle')
                .in('id', businessProfileIds);
            businessProfiles = bProfiles || [];
        }

        // 3. Combinar mensajes con perfiles
        const profileMap: Record<string, any> = {};
        for (const p of profiles || []) profileMap[p.id] = p;

        const bProfileMap: Record<string, any> = {};
        for (const bp of businessProfiles) bProfileMap[bp.id] = bp;

        const messagesWithProfiles = messages.map(m => {
            const businessId = m.business_profile_id;
            let profileToAttach = profileMap[m.user_id] ?? null;

            if (businessId && bProfileMap[businessId]) {
                const bp = bProfileMap[businessId];
                profileToAttach = {
                    id: m.user_id,
                    full_name: bp.name,
                    nickname: bp.handle,
                    avatar_url: bp.avatar_url,
                    is_business: true,
                    business_profile_id: bp.id
                };
            }

            return {
                ...m,
                profiles: profileToAttach,
            };
        }).filter((m: any) => includeSystem || !String(m.message || '').startsWith(PODCAST_SHOUTOUT_PREFIX));

        return NextResponse.json({ messages: messagesWithProfiles });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}

// POST: Enviar mensaje de chat
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const admin = supabaseLiveDataAdmin();
        const body = await req.json();
        const { session_id, message, business_profile_id } = body;

        if (!session_id || !message || typeof message !== 'string') {
            return NextResponse.json({ error: 'session_id y message requeridos' }, { status: 400 });
        }

        if (message.trim().length === 0 || message.length > 500) {
            return NextResponse.json({ error: 'Mensaje debe ser entre 1 y 500 caracteres' }, { status: 400 });
        }

        // ── Moderar contenido ──────────────────────────────────────────────────
        const mod = moderateMessage(message);
        if (mod.blocked) {
            return NextResponse.json({ error: mod.reason || 'Mensaje no permitido' }, { status: 400 });
        }

        // Verificar sesión activa y obtener host_id (el host siempre puede escribir)
        const { data: session, error: sessionErr } = await admin
            .from('live_sessions')
            .select('id, status, host_id')
            .eq('id', session_id)
            .maybeSingle();

        if (sessionErr) {
            console.error('[chat] live_sessions:', sessionErr.message);
            return NextResponse.json({ error: 'No se pudo validar la sesión' }, { status: 500 });
        }
        if (!session || (session.status !== 'live' && session.status !== 'active')) {
            return NextResponse.json({ error: 'La sesión no está en vivo' }, { status: 400 });
        }

        const isHost = session.host_id && auth.effectiveUserId === session.host_id;

        // ── Verificar si el usuario está baneado/silenciado (el host/administrador NUNCA) ────────────────────
        if (!isHost) {
            const banRes = await admin
                .from('live_chat_bans')
                .select('id, action, session_id, expires_at')
                .eq('user_id', auth.effectiveUserId)
                .in('action', ['ban', 'mute'])
                .eq('is_active', true);
            if (banRes.error) {
                console.warn('[chat] live_chat_bans omitido:', banRes.error.message);
            } else {
                const now = Date.now();
                const rows = (banRes.data ?? []) as {
                    action?: string;
                    session_id?: string | null;
                    expires_at?: string | null;
                }[];
                const ban = rows.find((b) => {
                    if (b.expires_at) {
                        const t = new Date(b.expires_at).getTime();
                        if (Number.isFinite(t) && t <= now) return false;
                    }
                    const globalBan = b.session_id == null;
                    const sessionBan = b.session_id === session_id;
                    return globalBan || sessionBan;
                });
                if (ban) {
                    const reason =
                        ban.action === 'ban'
                            ? 'Estás bloqueado y no puedes participar en el chat'
                            : 'Estás silenciado y no puedes enviar mensajes';
                    return NextResponse.json({ error: reason }, { status: 403 });
                }
            }
        }

        // Insertar mensaje (content + message para esquemas legacy)
        const { data: msg, error } = await insertLiveChatMessage(admin, {
            session_id,
            user_id: auth.effectiveUserId,
            business_profile_id: business_profile_id || null, // Guardar identidad de negocio
            message: message.trim(),
        });

        if (error) {
            const em = error.message || '';
            if (/foreign key|profiles|user_id|violates/i.test(em)) {
                return NextResponse.json(
                    {
                        error:
                            'No se pudo guardar el mensaje: tu usuario debe existir en perfiles del proyecto Live (misma cuenta que el login). Si acabas de registrarte, actualiza tu perfil o contacta soporte.',
                        detail: em,
                    },
                    { status: 400 },
                );
            }
            return NextResponse.json({ error: em }, { status: 500 });
        }

        // Obtener perfil del usuario o perfil de negocio para devolver mensaje completo
        let profileToAttach = null;
        if (msg.business_profile_id) {
            const { data: bp } = await admin
                .from('business_profiles')
                .select('id, name, avatar_url, handle')
                .eq('id', msg.business_profile_id)
                .maybeSingle();
            if (bp) {
                profileToAttach = {
                    id: auth.effectiveUserId,
                    full_name: bp.name,
                    nickname: bp.handle,
                    avatar_url: bp.avatar_url,
                    is_business: true,
                    business_profile_id: bp.id
                };
            }
        } else {
            const { data: profile } = await admin
                .from('profiles')
                .select('id, full_name, nickname, avatar_url')
                .eq('id', auth.effectiveUserId)
                .maybeSingle();
            profileToAttach = profile;
        }

        return NextResponse.json({
            ok: true,
            message: { ...msg, profiles: profileToAttach ?? null },
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message }, { status: 500 });
    }
}
