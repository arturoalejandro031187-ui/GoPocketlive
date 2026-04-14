import { WalletBridge, WALLET_BRIDGE_CONNECTIVITY_ERROR, isPocketCashBridgeConfigured } from '@/lib/bridge/wallet';
import { debitFromLedger, creditToLedger } from '@/lib/ledger/direct';

export async function pocketDebit(
  userId: string,
  amount: number,
  refId: string,
  concept: string,
  refType = 'other'
): Promise<{ ok: true; balance: number } | { ok: false; error: string; balance?: number }> {
  if (isPocketCashBridgeConfigured()) {
    const r = await WalletBridge.debit(userId, amount, refId, concept);
    if (r.ok) return { ok: true, balance: r.balance! };
    if (r.error !== WALLET_BRIDGE_CONNECTIVITY_ERROR) {
      return { ok: false, error: r.error || 'debit_failed', balance: r.balance };
    }
  }
  const ledger = await debitFromLedger(userId, amount, concept, refType, refId);
  if (!ledger.ok) {
    return { ok: false, error: ledger.error || 'debit_failed', balance: ledger.balance };
  }
  return { ok: true, balance: ledger.balance };
}

export async function pocketCredit(
  userId: string,
  amount: number,
  refId: string,
  concept: string,
  refType = 'other'
): Promise<{ ok: true } | { ok: false; error?: string }> {
  if (amount <= 0) return { ok: true };
  if (isPocketCashBridgeConfigured()) {
    const r = await WalletBridge.credit(userId, amount, refId, concept);
    if (r.ok) return { ok: true };
    if (r.error !== WALLET_BRIDGE_CONNECTIVITY_ERROR) {
      return { ok: false, error: r.error || 'credit_failed' };
    }
  }
  const r = await creditToLedger(userId, amount, concept, refType, refId);
  return r.ok ? { ok: true } : { ok: false, error: r.error || 'credit_failed' };
}
