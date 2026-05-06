/**
 * Módulo central de emisión de notificaciones.
 *
 * Un solo punto de entrada para todos los eventos de la app.
 * Orquesta: in-app → email (→ push en el futuro).
 *
 * Llamar DESPUÉS de que la transacción principal haya tenido éxito.
 * En rutas API (Vercel/serverless): **await emitNotification(...)** antes de devolver la respuesta;
 * si solo haces `void emitNotification()`, el proceso puede cerrarse y el insert nunca llega a BD.
 */

import { NotificationKind, NOTIFICATION_KINDS } from './kinds';
import { insertInAppNotification } from './channels/in-app';
import { sendNotificationEmail } from './channels/email';
import { sendWebPushToUser } from './channels/web-push';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';

const PIPELINE_ENABLED = process.env.NOTIFICATIONS_PIPELINE_ENABLED !== 'false';

interface EmitParams {
    /** Tipo de notificación */
    kind: NotificationKind;
    /** UUID del usuario que recibe la notificación */
    recipientId?: string;
    /** Alias obsoleto — usar `recipientId` */
    recipientUserId?: string;
    /** Título para in-app */
    title: string;
    /** Cuerpo para in-app */
    body: string;
    /** URL de destino al clickear */
    linkTo?: string;
    /** Datos adicionales (payload flexible) */
    data?: Record<string, any>;
    /** HTML del email (si aplica) — usar los builders de templates/base.ts */
    emailHtml?: string;
    /** Subject personalizado (opcional, por defecto usa el del kind) */
    emailSubject?: string;
}

/**
 * Emite una notificación a un usuario.
 * In-app siempre. Email solo si el kind lo tiene habilitado.
 * No lanza excepciones — loguea errores internamente.
 */
export async function emitNotification(params: EmitParams): Promise<void> {
    const kindConfig = NOTIFICATION_KINDS[params.kind];
    if (!kindConfig) {
        console.warn(`[emitNotification] Unknown kind: ${params.kind}`);
        return;
    }

    const recipientId = params.recipientId ?? params.recipientUserId;
    if (!recipientId) {
        console.warn(`[emitNotification] Missing recipientId for kind: ${params.kind}`);
        return;
    }

    // 1. In-app (siempre, aunque pipeline esté deshabilitado)
    try {
        await insertInAppNotification({
            recipientId,
            kind: params.kind,
            title: params.title,
            body: params.body,
            linkTo: params.linkTo,
            data: params.data,
        });
    } catch (err) {
        console.error('[emitNotification] in-app failed:', err);
    }

    try {
        await sendWebPushToUser(recipientId, {
            title: params.title,
            body: params.body,
            url: params.linkTo || null,
        });
    } catch (err) {
        console.warn('[emitNotification] web push:', err);
    }

    // Si pipeline está deshabilitado, solo in-app (+ push arriba)
    if (!PIPELINE_ENABLED) return;

    // 2. Email (solo si el kind lo incluye por defecto)
    const channels = kindConfig.defaultChannels;
    if (channels.includes('email') && params.emailHtml) {
        try {
            // Obtener email del usuario
            const email = await getUserEmail(recipientId);
            if (email) {
                await sendNotificationEmail({
                    to: email,
                    kind: params.kind,
                    subject: params.emailSubject,
                    html: params.emailHtml,
                    data: params.data,
                });
            }
        } catch (err) {
            console.error('[emitNotification] email failed:', err);
        }
    }

    // 3. Push (futuro — canal push aquí)
}

/**
 * Emite notificaciones a múltiples usuarios (batch).
 * Útil para "live_started" a todos los seguidores.
 */
export async function emitNotificationBatch(
    recipientIds: string[],
    params: Omit<EmitParams, 'recipientId'>
): Promise<void> {
    const BATCH_SIZE = 10;
    for (let i = 0; i < recipientIds.length; i += BATCH_SIZE) {
        const batch = recipientIds.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
            batch.map((id) => emitNotification({ ...params, recipientId: id }))
        );
    }
}

/**
 * Campana del perfil de empresa (`business_notifications`) + email al dueño.
 * No escribe en `notifications` del usuario (la campana en modo negocio solo lee `business_notifications`).
 */
export async function emitBusinessProfileNotification(params: {
    businessProfileId: string;
    ownerUserId: string;
    kind: NotificationKind;
    title: string;
    body: string;
    linkTo?: string;
    data?: Record<string, any>;
    emailHtml?: string;
    emailSubject?: string;
}): Promise<void> {
    const kindConfig = NOTIFICATION_KINDS[params.kind];
    if (!kindConfig) {
        console.warn(`[emitBusinessProfileNotification] Unknown kind: ${params.kind}`);
        return;
    }

    try {
        const db = supabaseAdminLive();
        const dataPayload = {
            ...(params.data || {}),
            kind: params.kind,
            title: params.title,
            body: params.body,
            ...(params.linkTo ? { link_to: params.linkTo } : {}),
        };
        const { error } = await db.from('business_notifications').insert({
            business_profile_id: params.businessProfileId,
            type: params.kind,
            data: dataPayload,
            is_read: false,
        });
        if (error) console.error('[emitBusinessProfileNotification] insert:', error.message);
    } catch (err) {
        console.error('[emitBusinessProfileNotification] insert failed:', err);
    }

    try {
        await sendWebPushToUser(params.ownerUserId, {
            title: params.title,
            body: params.body,
            url: params.linkTo || null,
        });
    } catch (err) {
        console.warn('[emitBusinessProfileNotification] web push:', err);
    }

    if (!PIPELINE_ENABLED) return;

    const channels = kindConfig.defaultChannels;
    if (!channels.includes('email') || !params.emailHtml) return;

    try {
        const email = await getUserEmail(params.ownerUserId);
        if (email) {
            await sendNotificationEmail({
                to: email,
                kind: params.kind,
                subject: params.emailSubject,
                html: params.emailHtml,
                data: params.data,
            });
        }
    } catch (err) {
        console.error('[emitBusinessProfileNotification] email failed:', err);
    }
}

// ── Helpers ────────────────────────────────────────────────────────

async function getUserEmail(userId: string): Promise<string | null> {
    try {
        const db = supabaseAdminLive();
        const { data } = await db.from('profiles').select('email').eq('id', userId).maybeSingle();
        const fromProfile = data?.email && String(data.email).includes('@') ? String(data.email).trim() : null;
        if (fromProfile) return fromProfile;

        const authAdmin = supabaseAuthAdmin();
        const { data: authData } = await authAdmin.auth.admin.getUserById(userId);
        const fromAuth = authData?.user?.email?.trim();
        return fromAuth && fromAuth.includes('@') ? fromAuth : null;
    } catch {
        return null;
    }
}
