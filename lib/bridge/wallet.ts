import { getBridgeHeaders } from './security';
import { supabaseAdminLedger } from '../supabase/admin';

/**
 * Cliente de Wallet Bridge para GoPocket Live.
 * Centraliza toda la lógica de consumo de saldo desde el microservicio de PocketCash.
 */

/** Mensaje cuando no hay URL de PocketCash o falla la red (misma cadena que usan los catch). */
export const WALLET_BRIDGE_CONNECTIVITY_ERROR = 'Error de conectividad con la Central de Pagos';

/** True solo si hay URL explícita (no usar localhost por defecto en Vercel: rompe saldo y pagos). */
export function isPocketCashBridgeConfigured(): boolean {
    return Boolean(getPocketCashApiBaseUrl());
}

function getPocketCashApiBaseUrl(): string | null {
    /** Solo PocketCash — GoPocket (marketplace) es otro deploy (`lib/bridge/gopocket.ts`). */
    const fromEnv = (process.env.POCKETCASH_API_URL || '').trim();
    if (fromEnv) return fromEnv.replace(/\/$/, '');
    if (process.env.NODE_ENV === 'development') {
        return 'http://localhost:3000';
    }
    return null;
}

export type WalletResponse = {
    ok: boolean;
    balance?: number;
    transaction_id?: string;
    error?: string;
};

/** Respuesta explícita del bridge de saldo (para dashboard / monedero). */
export type PocketCashBalanceResult =
    | { ok: true; balance: number }
    | { ok: false; error: string };

export type PocketCashTransactionsResult =
    | { ok: true; transactions: Array<{ id: string; amount: number; type: string; description: string; created_at: string }> }
    | { ok: false; error: string };

/**
 * Saldo desde PocketCash (Prioriza Ledger directo, fallback Bridge HTTP).
 * Realiza un mirroring asíncrono para mantener la DB local sincronizada.
 */
export async function pocketCashBridgeFetchBalance(userId: string): Promise<PocketCashBalanceResult> {
    const syncMirror = async (bal: number) => {
        try {
            const { MirrorBridge } = await import('./mirror');
            void MirrorBridge.syncWalletBalance(userId, bal);
        } catch (e) {
            console.error('[pocketCashBridgeFetchBalance] Mirror sync failed:', e);
        }
    };

    // 1. Intento Directo vía Ledger (High Performance)
    // supabaseAdminLedger() lanza si las vars de entorno no están — capturar aquí
    try {
        let ledger;
        try {
            ledger = supabaseAdminLedger();
        } catch (envErr) {
            // Vars de entorno del Ledger no configuradas en este entorno; pasar al bridge HTTP
            console.warn('[pocketCashBridgeFetchBalance] Ledger env vars missing, falling back to HTTP bridge');
        }

        if (ledger) {
            const { data, error } = await ledger
                .from('wallets')
                .select('balance')
                .eq('user_id', userId)
                .maybeSingle();
            
            if (!error) {
                // Conexión exitosa al Ledger — si data es null el usuario aún no tiene wallet (saldo 0)
                const balance = data ? Number(data.balance) || 0 : 0;
                void syncMirror(balance);
                return { ok: true, balance };
            }
            // Solo si hay un error de DB caemos al bridge HTTP
            console.warn('[pocketCashBridgeFetchBalance] Ledger DB error, trying HTTP bridge:', error.message);
        }
    } catch (ledgerErr) {
        // Silenciosamente fallamos al bridge si falla la red directa
        console.warn('[pocketCashBridgeFetchBalance] Direct ledger query failed:', ledgerErr);
    }

    // 2. Fallback Bridge HTTP
    const base = getPocketCashApiBaseUrl();
    if (!base) return { ok: false, error: 'not_configured' };
    try {
        const res = await fetch(`${base}/api/bridge/wallet/balance?user_id=${encodeURIComponent(userId)}`, {
            method: 'GET',
            headers: getBridgeHeaders({ user_id: userId }),
        });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; balance?: number; error?: string };
        if (!res.ok) return { ok: false, error: data.error || `http_${res.status}` };
        if (!data.ok) return { ok: false, error: data.error || 'bridge_error' };
        
        const balance = Number(data.balance) || 0;
        void syncMirror(balance);
        return { ok: true, balance };
    } catch (e) {
        console.error('[pocketCashBridgeFetchBalance]', e);
        return { ok: false, error: 'network' };
    }
}

/**
 * Movimientos desde PocketCash (HTTP bridge).
 */
export async function pocketCashBridgeFetchTransactions(
    userId: string,
    limit = 50
): Promise<PocketCashTransactionsResult> {
    const base = getPocketCashApiBaseUrl();
    if (!base) return { ok: false, error: 'not_configured' };
    const payload = { user_id: userId, limit };
    try {
        const qs = new URLSearchParams({ user_id: userId, limit: String(limit) });
        const res = await fetch(`${base}/api/bridge/wallet/transactions?${qs}`, {
            method: 'GET',
            headers: getBridgeHeaders(payload),
        });
        const data = (await res.json().catch(() => ({}))) as {
            ok?: boolean;
            transactions?: Array<{ id: string; amount: number; type: string; description: string; created_at: string }>;
            error?: string;
        };
        if (!res.ok) return { ok: false, error: data.error || `http_${res.status}` };
        if (!data.ok) return { ok: false, error: data.error || 'bridge_error' };
        return { ok: true, transactions: data.transactions || [] };
    } catch (e) {
        console.error('[pocketCashBridgeFetchTransactions]', e);
        return { ok: false, error: 'network' };
    }
}

export const WalletBridge = {
    /**
     * Obtiene el saldo disponible de un usuario.
     */
    getBalance: async (userId: string): Promise<number> => {
        const base = getPocketCashApiBaseUrl();
        if (!base) return 0;
        try {
            const res = await fetch(`${base}/api/bridge/wallet/balance?user_id=${userId}`, {
                method: 'GET',
                headers: getBridgeHeaders({ user_id: userId }),
            });
            const data = await res.json();
            return data.ok ? data.balance : 0;
        } catch (error) {
            console.error('[WalletBridge.getBalance] Error:', error);
            return 0;
        }
    },

    /**
     * Ejecuta un débito (cobro) de forma segura e idempotente.
     * @param userId ID del usuario a cobrar.
     * @param amount Cantidad a cobrar (en monedas).
     * @param refId Referencia de la transacción (para idempotencia).
     * @param concept Concepto del cobro.
     */
    debit: async (
        userId: string, 
        amount: number, 
        refId: string, 
        concept: string
    ): Promise<WalletResponse> => {
        const payload = {
            user_id: userId,
            amount,
            transaction_id: refId,
            concept,
            action: 'debit'
        };

        const base = getPocketCashApiBaseUrl();
        if (!base) {
            return { ok: false, error: WALLET_BRIDGE_CONNECTIVITY_ERROR };
        }
        try {
            const res = await fetch(`${base}/api/bridge/wallet/transaction`, {
                method: 'POST',
                headers: getBridgeHeaders(payload),
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            const result = {
                ok: res.ok,
                balance: data.balance_snapshot,
                transaction_id: data.ledger_id,
                error: data.error
            };

            // ── MIRRORING SYNC (The Architect) ──────────────────────────────
            // Sincronizamos el saldo resultante en el proyecto Standalone Live
            if (result.ok && result.balance !== undefined) {
                const { MirrorBridge } = await import('./mirror');
                void MirrorBridge.syncWalletBalance(userId, result.balance);
            }
            // ────────────────────────────────────────────────────────────────

            return result;
        } catch (error) {
            console.error('[WalletBridge.debit] Error:', error);
            return { ok: false, error: WALLET_BRIDGE_CONNECTIVITY_ERROR };
        }
    },

    /**
     * Ejecuta un crédito (abono).
     */
    credit: async (
        userId: string, 
        amount: number, 
        refId: string, 
        concept: string
    ): Promise<WalletResponse> => {
        const payload = {
            user_id: userId,
            amount,
            transaction_id: refId,
            concept,
            action: 'credit'
        };

        const base = getPocketCashApiBaseUrl();
        if (!base) {
            return { ok: false, error: WALLET_BRIDGE_CONNECTIVITY_ERROR };
        }
        try {
            const res = await fetch(`${base}/api/bridge/wallet/transaction`, {
                method: 'POST',
                headers: getBridgeHeaders(payload),
                body: JSON.stringify(payload),
            });

            const data = await res.json();
            const result = {
                ok: res.ok,
                balance: data.balance_snapshot,
                transaction_id: data.ledger_id,
                error: data.error
            };

            // ── MIRRORING SYNC (The Architect) ──────────────────────────────
            if (result.ok && result.balance !== undefined) {
                const { MirrorBridge } = await import('./mirror');
                void MirrorBridge.syncWalletBalance(userId, result.balance);
            }
            // ────────────────────────────────────────────────────────────────

            return result;
        } catch (error) {
            console.error('[WalletBridge.credit] Error:', error);
            return { ok: false, error: WALLET_BRIDGE_CONNECTIVITY_ERROR };
        }
    }
};
