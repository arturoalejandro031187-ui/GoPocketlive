import { pocketCashBridgeFetchBalance } from '@/lib/bridge/wallet';

/**
 * Saldo PocketCash (MXN) para UI de compras (almacén vídeo, etc.).
 * Misma lógica que `/api/bridge/wallet/balance`: ledger central + bridge HTTP (no GoCoins).
 */
export async function fetchPocketCashBalance(userId: string): Promise<number> {
    const bal = await pocketCashBridgeFetchBalance(userId);
    if (!bal.ok) return 0;
    const n = Number(bal.balance);
    return Number.isFinite(n) ? n : 0;
}
