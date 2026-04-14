import { verifyRawBodySignature } from './security';

const MIN_SECRET_LEN_PRODUCTION = 32;

/**
 * Valida peticiones entrantes firmadas con BRIDGE_SECRET (servidor ↔ servidor).
 * No usa JWT de usuario; la autenticación es HMAC del body crudo.
 */
export function verifyBridgeInboundRequest(
    rawBody: string,
    signature: string | null,
    bridgeClientHeader: string | null
): { ok: true } | { ok: false; status: number; message: string } {
    const secret = (process.env.BRIDGE_SECRET || '').trim();
    if (process.env.VERCEL) {
        if (!secret) {
            return {
                ok: false,
                status: 503,
                message: 'BRIDGE_SECRET no está definido en Vercel (requerido para el bridge entrante).',
            };
        }
        if (secret.length < MIN_SECRET_LEN_PRODUCTION) {
            return {
                ok: false,
                status: 503,
                message:
                    'BRIDGE_SECRET en Vercel debe tener al menos 32 caracteres. Usa un valor aleatorio largo.',
            };
        }
    }

    if (!verifyRawBodySignature(rawBody, signature)) {
        return {
            ok: false,
            status: 401,
            message:
                'Firma bridge inválida o ausente. Firma el body JSON crudo (UTF-8) con HMAC-SHA256 y BRIDGE_SECRET.',
        };
    }

    const allow = (process.env.BRIDGE_INBOUND_ALLOWED_CLIENTS || '').trim();
    if (allow) {
        const allowed = new Set(
            allow
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
        );
        const client = (bridgeClientHeader || '').trim();
        if (!client || !allowed.has(client)) {
            return {
                ok: false,
                status: 403,
                message:
                    'x-bridge-client no autorizado. Configura BRIDGE_INBOUND_ALLOWED_CLIENTS en Live y envía el mismo id en el header.',
            };
        }
    }

    return { ok: true };
}
