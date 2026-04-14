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
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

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

    // Si pipeline está deshabilitado, solo in-app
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

// ── Helpers ────────────────────────────────────────────────────────

async function getUserEmail(userId: string): Promise<string | null> {
    try {
        const db = supabaseAdminLive();
        const { data, error } = await db
            .from('profiles')
            .select('email')
            .eq('id', userId)
            .single();

        if (error || !data?.email) return null;
        return data.email;
    } catch {
        return null;
    }
}
