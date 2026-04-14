/**
 * lib/ledger/direct.ts
 * Operaciones directas al Ledger centralizado (PocketCash Supabase xrvdhczenmpkypolcrwq).
 * Úsalo desde rutas de servidor (API routes / Server Actions), NUNCA desde el cliente.
 */
import { supabaseAdminLedger } from '@/lib/supabase/admin';

export interface LedgerResult {
    ok: boolean;
    balance: number;
    transactionId?: string;
    error?: string;
}

/**
 * Debita saldo del usuario en el Ledger centralizado.
 * Usa la RPC atómica `manage_pocket_funds` con tipo 'debit'.
 */
export async function debitFromLedger(
    userId: string,
    amount: number,
    concept: string,
    refType: string = 'other',
    refId?: string
): Promise<LedgerResult> {
    try {
        const ledger = supabaseAdminLedger();

        // Verificar saldo antes de intentar el débito
        const { data: wallet } = await ledger
            .from('wallets')
            .select('balance')
            .eq('user_id', userId)
            .maybeSingle();

        const currentBalance = Number(wallet?.balance ?? 0);
        if (currentBalance < amount) {
            return {
                ok: false,
                balance: currentBalance,
                error: 'Saldo insuficiente en PocketCash',
            };
        }

        const { data, error } = await ledger.rpc('manage_pocket_funds', {
            p_user_id: userId,
            p_amount: amount,
            p_type: 'debit',
            p_concept: concept,
            p_ref_type: refType,
            p_ref_id: refId ?? null,
        });

        if (error) return { ok: false, balance: currentBalance, error: error.message };

        const result = data as { success: boolean; message: string; transaction_id: string };
        if (!result?.success) {
            return { ok: false, balance: currentBalance, error: result?.message || 'debit_failed' };
        }

        // Leer saldo actualizado post-débito
        const { data: updated } = await ledger
            .from('wallets')
            .select('balance')
            .eq('user_id', userId)
            .maybeSingle();

        return {
            ok: true,
            balance: Number(updated?.balance ?? 0),
            transactionId: result.transaction_id,
        };
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'ledger_error';
        return { ok: false, balance: 0, error: msg };
    }
}

/**
 * Acredita saldo al usuario en el Ledger centralizado.
 * Usa la RPC atómica `manage_pocket_funds` con tipo 'credit'.
 */
export async function creditToLedger(
    userId: string,
    amount: number,
    concept: string,
    refType: string = 'other',
    refId?: string
): Promise<LedgerResult> {
    try {
        const ledger = supabaseAdminLedger();

        const { data, error } = await ledger.rpc('manage_pocket_funds', {
            p_user_id: userId,
            p_amount: amount,
            p_type: 'credit',
            p_concept: concept,
            p_ref_type: refType,
            p_ref_id: refId ?? null,
        });

        if (error) return { ok: false, balance: 0, error: error.message };

        const result = data as { success: boolean; message: string; transaction_id: string };
        if (!result?.success) {
            return { ok: false, balance: 0, error: result?.message || 'credit_failed' };
        }

        const { data: updated } = await ledger
            .from('wallets')
            .select('balance')
            .eq('user_id', userId)
            .maybeSingle();

        return {
            ok: true,
            balance: Number(updated?.balance ?? 0),
            transactionId: result.transaction_id,
        };
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'ledger_error';
        return { ok: false, balance: 0, error: msg };
    }
}

/**
 * Lee el saldo actual del usuario desde el Ledger (fuente única de verdad).
 */
export async function getBalanceFromLedger(userId: string): Promise<number> {
    try {
        const ledger = supabaseAdminLedger();
        const { data } = await ledger
            .from('wallets')
            .select('balance')
            .eq('user_id', userId)
            .maybeSingle();
        return Number(data?.balance ?? 0);
    } catch {
        return 0;
    }
}
