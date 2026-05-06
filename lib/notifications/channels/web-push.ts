/**
 * Web Push (Chrome, Edge, Firefox; iOS Safari solo en PWA instalada).
 * Requiere VAPID_* en servidor y que el usuario haya activado push en /dashboard/notificaciones.
 */

import webpush from 'web-push';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

let vapidConfigured = false;

function ensureVapid(): boolean {
    if (vapidConfigured) return true;
    const publicKey = (process.env.VAPID_PUBLIC_KEY || '').trim();
    const privateKey = (process.env.VAPID_PRIVATE_KEY || '').trim();
    const subject = (process.env.VAPID_SUBJECT || '').trim() || 'mailto:soporte@gopocket.com.mx';
    if (!publicKey || !privateKey) return false;
    webpush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
    return true;
}

type PushPayload = {
    title: string;
    body: string;
    /** Ruta o URL; el service worker resuelve rutas relativas al origen. */
    url?: string | null;
};

/**
 * Envía a todas las suscripciones push del usuario. Ignora errores de red por suscripción inválida.
 */
export async function sendWebPushToUser(userId: string, payload: PushPayload): Promise<void> {
    if (!ensureVapid()) return;

    const uid = String(userId || '').trim();
    if (!uid) return;

    try {
        const db = supabaseAdminLive();
        const { data: settings } = await db
            .from('notification_channel_settings')
            .select('push_enabled')
            .eq('user_id', uid)
            .maybeSingle();
        if (settings && (settings as { push_enabled?: boolean }).push_enabled === false) return;

        const { data: subs, error } = await db
            .from('push_subscriptions')
            .select('endpoint, p256dh, auth')
            .eq('user_id', uid);

        if (error || !subs?.length) return;

        const url = (payload.url && String(payload.url).trim()) || '/dashboard';
        const body = JSON.stringify({
            title: payload.title,
            body: payload.body || '',
            url,
        });

        await Promise.allSettled(
            subs.map(async (row) => {
                const endpoint = String((row as { endpoint: string }).endpoint || '');
                const p256dh = String((row as { p256dh: string }).p256dh || '');
                const auth = String((row as { auth: string }).auth || '');
                if (!endpoint || !p256dh || !auth) return;

                const subscription = { endpoint, keys: { p256dh, auth } };
                try {
                    await webpush.sendNotification(subscription, body, { TTL: 3600 });
                } catch (e: unknown) {
                    const status = (e as { statusCode?: number })?.statusCode;
                    if (status === 410 || status === 404) {
                        await db.from('push_subscriptions').delete().eq('endpoint', endpoint);
                    } else {
                        console.warn('[web-push] send failed:', status, e);
                    }
                }
            })
        );
    } catch (e) {
        console.error('[web-push] sendWebPushToUser:', e);
    }
}
