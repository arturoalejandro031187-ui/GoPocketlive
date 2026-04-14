/**
 * Canal de email: envía notificaciones vía Resend.
 * Fire-and-forget con logging. No bloquea la respuesta HTTP.
 */

import { Resend } from 'resend';
import { NotificationKind, NOTIFICATION_KINDS } from '../kinds';

const resendKey = (process.env.RESEND_API_KEY || '').trim();
const fromEmail = (process.env.RESEND_FROM_EMAIL || 'GoPocket Live <noreply@gopocket.com.mx>').trim();

let resend: Resend | null = null;
if (resendKey) {
    resend = new Resend(resendKey);
}

interface SendEmailParams {
    to: string;
    kind: NotificationKind;
    subject?: string;
    html: string;
    data?: Record<string, any>;
}

export async function sendNotificationEmail(params: SendEmailParams): Promise<boolean> {
    if (!resend) {
        console.warn('[notifications/email] RESEND_API_KEY not configured, skipping email');
        return false;
    }

    if (!params.to || !params.to.includes('@')) {
        console.warn('[notifications/email] Invalid email address:', params.to);
        return false;
    }

    const kindConfig = NOTIFICATION_KINDS[params.kind];
    const subject = params.subject || kindConfig?.emailSubject(params.data || {}) || 'GoPocket Live';

    try {
        const { error } = await resend.emails.send({
            from: fromEmail,
            to: params.to,
            subject,
            html: params.html,
        });

        if (error) {
            console.error('[notifications/email] Resend error:', error);
            return false;
        }

        return true;
    } catch (err) {
        console.error('[notifications/email] Failed to send:', err);
        return false;
    }
}
