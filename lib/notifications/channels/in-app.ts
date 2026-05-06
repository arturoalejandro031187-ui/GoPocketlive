/**
 * Canal in-app: inserta la notificación en la tabla `notifications`
 * para que la UI existente (NotificationCenter, NotificationsPanel) la muestre.
 *
 * En producción el esquema puede ser el “moderno” (body, link_to, is_read, kind, data)
 * o el legado como en notify-followers (message, link, read, type semántico).
 */

import { supabaseAdminLive } from '@/lib/supabase/multi-client';

interface InAppNotificationParams {
    recipientId: string;
    kind: string;
    title: string;
    body: string;
    linkTo?: string;
    data?: Record<string, any>;
}

function isMissingColumn(msg: string): boolean {
    const m = (msg || '').toLowerCase();
    return (
        m.includes('column') ||
        m.includes('does not exist') ||
        m.includes('schema cache') ||
        m.includes('could not find')
    );
}

export async function insertInAppNotification(params: InAppNotificationParams): Promise<boolean> {
    try {
        const db = supabaseAdminLive();
        const dataPayload = { ...(params.data || {}), kind: params.kind };

        const modern = {
            user_id: params.recipientId,
            type: 'notification',
            kind: params.kind,
            title: params.title,
            body: params.body,
            link_to: params.linkTo || null,
            data: dataPayload,
            is_read: false,
        };

        let { error } = await db.from('notifications').insert(modern);
        if (!error) return true;

        console.warn('[notifications/in-app] primary insert failed:', error.message);

        if (isMissingColumn(error.message || '')) {
            const modernNoKind = { ...modern };
            delete (modernNoKind as Record<string, unknown>).kind;
            ({ error } = await db.from('notifications').insert(modernNoKind));
            if (!error) return true;
        }

        const legacy = {
            user_id: params.recipientId,
            type: params.kind,
            title: params.title,
            message: params.body,
            link: params.linkTo || null,
            read: false,
            /** Sin esto, en BD “mixtas” el fallback legado perdía actor_name / actor_avatar (GoMart, etc.). */
            data: dataPayload,
        };
        ({ error } = await db.from('notifications').insert(legacy));
        if (!error) return true;

        const legacyNoLink = { ...legacy };
        delete (legacyNoLink as Record<string, unknown>).link;
        ({ error } = await db.from('notifications').insert(legacyNoLink));
        if (!error) return true;

        const legacyNoData = { ...legacyNoLink };
        delete (legacyNoData as Record<string, unknown>).data;
        ({ error } = await db.from('notifications').insert(legacyNoData));
        if (!error) return true;

        const bodyIsRead = {
            user_id: params.recipientId,
            type: params.kind,
            title: params.title,
            body: params.body,
            link_to: params.linkTo || null,
            is_read: false,
            data: dataPayload,
        };
        ({ error } = await db.from('notifications').insert(bodyIsRead));
        if (!error) return true;

        const bodyIsReadNoData = { ...bodyIsRead };
        delete (bodyIsReadNoData as Record<string, unknown>).data;
        ({ error } = await db.from('notifications').insert(bodyIsReadNoData));
        if (!error) return true;

        console.error('[notifications/in-app] All insert variants failed:', error);
        return false;
    } catch (err) {
        console.error('[notifications/in-app] Failed:', err);
        return false;
    }
}
