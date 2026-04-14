import crypto from 'crypto';

/**
 * Utilidad de Seguridad para el Bridge de GoPocket.
 * Permite firmar y verificar payloads entre microservicios (Live, Wallet, Marketplace).
 */

/** Solo desarrollo local sin .env; nunca usar en Vercel (VERCEL exige BRIDGE_SECRET). */
const DEV_FALLBACK_SECRET = 'dev_secret_change_me_6a6d647c719b';

function getBridgeSecret(): string {
    const env = (process.env.BRIDGE_SECRET || '').trim();
    if (env) return env;
    if (process.env.VERCEL) {
        throw new Error(
            '[bridge] BRIDGE_SECRET debe estar definido en las variables de entorno del proyecto Vercel.'
        );
    }
    return DEV_FALLBACK_SECRET;
}

/**
 * Crea una firma HMAC-SHA256 para un payload dado.
 */
export function signPayload(payload: any): string {
    const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
    return crypto
        .createHmac('sha256', getBridgeSecret())
        .update(data)
        .digest('hex');
}

/**
 * Verifica HMAC del cuerpo crudo (UTF-8). El cliente debe firmar exactamente los mismos bytes que envía en el body.
 * Recomendado para POST JSON desde pocket-app / marketplace.
 */
export function verifyRawBodySignature(rawBody: string, signature: string | null): boolean {
    if (!signature) return false;
    const expected = crypto.createHmac('sha256', getBridgeSecret()).update(rawBody, 'utf8').digest('hex');
    try {
        return crypto.timingSafeEqual(Buffer.from(signature, 'hex'), Buffer.from(expected, 'hex'));
    } catch {
        return false;
    }
}

/**
 * Verifica si una firma es válida para un payload.
 */
export function verifySignature(payload: any, signature: string): boolean {
    if (!signature) return false;
    const expected = signPayload(payload);
    try {
        // Usa timingSafeEqual para prevenir ataques de tiempo
        return crypto.timingSafeEqual(
            Buffer.from(signature, 'hex'),
            Buffer.from(expected, 'hex')
        );
    } catch {
        return false;
    }
}

/**
 * Crea los headers estándar para una petición al Bridge.
 */
export function getBridgeHeaders(payload: any) {
    return {
        'Content-Type': 'application/json',
        'x-bridge-signature': signPayload(payload),
        'x-bridge-client': 'gopocket-live-standalone'
    };
}
