# PocketCash — Checklist de integración con GoPocket Live

Este documento te guía para dejar **PocketCash conectado de forma estable** con `live.gopocket.com.mx`.

## Objetivo

Que GoPocket Live pueda:

- Consultar saldo en PocketCash (bridge)
- Debitar/creditar monedero desde compras/regalos en live
- Validar seguridad por firma HMAC (`BRIDGE_SECRET`)

## 1) Verifica que PocketCash tenga las rutas bridge

En el proyecto `pocketcash` deben existir estas rutas:

- `src/app/api/bridge/wallet/balance/route.ts`
- `src/app/api/bridge/wallet/transaction/route.ts`
- `src/lib/bridge/security.ts`

Contrato esperado por Live:

- `GET /api/bridge/wallet/balance?user_id=<uuid>`
  - Header: `x-bridge-signature`
  - Respuesta OK: `{ "ok": true, "balance": number }`
- `POST /api/bridge/wallet/transaction`
  - Body: `{ user_id, amount, transaction_id, concept, action: 'debit'|'credit' }`
  - Header: `x-bridge-signature`
  - Respuesta OK: `{ "balance_snapshot": number, "ledger_id": "..." }`

## 2) Variables de entorno en PocketCash (Vercel)

Proyecto Vercel: **`pocketcash`**

Configura en `Settings -> Environment Variables`:

- `NEXT_PUBLIC_SUPABASE_URL` = URL del proyecto Supabase **PocketCash**
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = anon key de Supabase **PocketCash**
- `SUPABASE_SERVICE_ROLE_KEY` = service role key de Supabase **PocketCash**
- `BRIDGE_SECRET` = secreto fuerte compartido con Live

> `BRIDGE_SECRET` debe ser exactamente igual al de `gopocket-live`.

## 3) Variables de entorno en GoPocket Live (Vercel)

Proyecto Vercel: **`gopocket-live`**

Configura:

- `POCKETCASH_API_URL` = dominio público de PocketCash, por ejemplo:
  - `https://pocketcash-rosy.vercel.app`
- `BRIDGE_SECRET` = mismo valor que en PocketCash

Notas:

- Sin slash final en `POCKETCASH_API_URL`
- Si cambias variables en Vercel, redeploy

## 4) Alineación de usuarios (crítico)

El bridge usa `user_id` como llave de wallet.

Para que el saldo coincida entre apps:

- El usuario de Live debe mapear al mismo `user_id` en `wallets` de PocketCash, o
- Debes tener estrategia de sincronización/mapeo entre ambos Auth

Si no hay alineación, verás:

- saldo en 0 en una app y no en la otra
- cobros aplicados a un usuario distinto

## 5) Pruebas rápidas en producción

### 5.1 Salud PocketCash

Abrir:

- `https://<tu-pocketcash>/api/health`

Debe responder 200.

### 5.2 Prueba de balance bridge

Desde Live, entrar a un live con sesión iniciada y validar que el badge de saldo se pinte.

Si no aparece:

- revisar logs de `gopocket-live` (`/api/bridge/wallet/balance`)
- revisar logs de `pocketcash` (`/api/bridge/wallet/balance`)

### 5.3 Prueba de compra

- Ejecutar una compra/regalo de bajo monto
- Confirmar que:
  - no sale “Error de conectividad con la Central de Pagos”
  - responde `ok: true`
  - saldo se actualiza

## 6) Troubleshooting

### Error: "Error de conectividad con la Central de Pagos"

Causas comunes:

- `POCKETCASH_API_URL` vacío o mal escrito
- `pocketcash` no desplegado o caído
- dominio incorrecto (preview en vez de production)
- timeout/red

### Error: "Firma inválida"

- `BRIDGE_SECRET` distinto entre `gopocket-live` y `pocketcash`
- body firmado no coincide con lo recibido (si editas contrato)

### Saldo no coincide

- IDs de usuario distintos entre Live y PocketCash
- wallet no creada para ese `user_id`

## 7) Deploy recomendado

### PocketCash

```bash
cd c:\Users\ALEJANDRO\Documents\pocketcash
npm run build
npx vercel --prod --yes
```

### GoPocket Live

```bash
cd c:\Users\ALEJANDRO\Documents\GOPOCKET LIVE ORIGINAL
npm run deploy
```

## 8) Checklist final (marcar)

- [ ] Rutas bridge existen en `pocketcash`
- [ ] `pocketcash` en producción y saludable
- [ ] `POCKETCASH_API_URL` correcto en `gopocket-live`
- [ ] `BRIDGE_SECRET` igual en ambos proyectos
- [ ] Compra de prueba exitosa
- [ ] Saldo visible en live y consistente
