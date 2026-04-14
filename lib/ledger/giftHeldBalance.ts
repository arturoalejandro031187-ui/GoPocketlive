import type { SupabaseClient } from '@supabase/supabase-js';

export const GIFT_RELEASE_REF = 'gift_release_to_available';
export const AVAILABLE_UNLOCK_REF = 'available_unlock';

type TxRow = {
  amount: unknown;
  type?: string | null;
  concept?: string | null;
  reference_type?: string | null;
};

/**
 * Crédito que suma al bucket "Regalos" (ingreso del autor/streamer).
 * Cubre reference_type explícito y movimientos donde PocketCash guardó otro ref pero el concepto es claro.
 */
export function isGiftIncomeCredit(row: TxRow): boolean {
  const t = String(row.type ?? '').toLowerCase();
  if (t !== 'credit') return false;

  const ref = String(row.reference_type ?? '').toLowerCase();
  if (['live_gift', 'post_gift', 'gift_received', 'gift'].includes(ref)) return true;

  const c = String(row.concept ?? '');
  if (/Regalo recibido en publicación/i.test(c)) return true;
  if (/Ingreso Regalo/i.test(c)) return true;
  if (/^Regalo recibido\s*\(/i.test(c.trim())) return true;
  if (/Regalo en vivo:/i.test(c) && !/Regalo enviado/i.test(c)) return true;

  return false;
}

function isGiftReleaseDebit(row: TxRow): boolean {
  const t = String(row.type ?? '').toLowerCase();
  if (t !== 'debit') return false;
  return String(row.reference_type ?? '') === GIFT_RELEASE_REF;
}

/**
 * Regalos "retenidos": créditos por regalos en vivo / post menos liberaciones a disponible.
 * Lee todas las filas del monedero (típicamente cientos); si crece mucho, convendrá un RPC en el ledger.
 */
export async function computeGiftHeldBalances(
  ledger: SupabaseClient,
  walletKey: string
): Promise<{ balance: number; giftIn: number; giftOut: number; giftHeld: number; available: number }> {
  const { data: w } = await ledger.from('wallets').select('balance').eq('user_id', walletKey).maybeSingle();
  const balance = Number(w?.balance ?? 0);

  const { data: allRows, error } = await ledger
    .from('wallet_transactions')
    .select('amount, type, concept, reference_type')
    .eq('wallet_id', walletKey);

  if (error) {
    console.error('[giftHeld] wallet_transactions', error.message);
  }

  const rows = (allRows || []) as TxRow[];
  const giftIn = rows.filter(isGiftIncomeCredit).reduce((s, r) => s + Number(r.amount), 0);
  const giftOut = rows.filter(isGiftReleaseDebit).reduce((s, r) => s + Number(r.amount), 0);

  const rawHeld = Math.max(0, giftIn - giftOut);
  const giftHeld = Math.min(balance, rawHeld);
  const available = Math.max(0, balance - giftHeld);

  return { balance, giftIn, giftOut, giftHeld, available };
}
