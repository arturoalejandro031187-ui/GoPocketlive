/**
 * GoPocket (marketplace) ↔ GoPocket Live — integración por API HTTP firmada.
 *
 * Son **tres** productos distintos:
 * - **GoPocket** — marketplace (`GOPOCKET_API_URL`)
 * - **GoPocket Live** — este repo (streaming)
 * - **PocketCash** — monedero; va por `lib/bridge/wallet.ts` + `POCKETCASH_API_URL` (no usar este archivo para wallet)
 *
 * Hoy Live consume en GoPocket (servidor a servidor, `BRIDGE_SECRET` + `getBridgeHeaders`):
 * - `POST /api/bridge/mirror/session`
 * - `POST /api/bridge/mirror/session-ended`
 *
 * Cuando añadas más endpoints en GoPocket (listados, pedidos, etc.), expón helpers aquí.
 */

export function getGoPocketMarketplaceBaseUrl(): string {
  const raw = (process.env.GOPOCKET_API_URL || '').trim();
  if (raw) return raw.replace(/\/$/, '');
  return 'https://www.gopocket.com.mx';
}
