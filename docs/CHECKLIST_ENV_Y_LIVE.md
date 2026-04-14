# Qué hacer: entorno GoPocket Live (local y Vercel)

Guía práctica para evitar errores como **`supabaseKey is required`**, **`Invalid API key`** y problemas al pulsar **«Creando sesión…»** en `/live/preview`.

---

## 1. Desarrollo local (PowerShell / tu PC)

1. Copia `.env.example` a **`.env.local`** en la raíz del repo (si no existe).
2. Rellena al menos:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
3. Si usas base **Live** separada, añade también:
   - `NEXT_PUBLIC_SUPABASE_URL_LIVE`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE`
   - `SUPABASE_URL_LIVE`
   - `SUPABASE_SERVICE_ROLE_KEY_LIVE`
4. Añade **LiveKit** (mismo valor que en Vercel si vas a probar ir en vivo):
   - `LIVEKIT_URL`
   - `LIVEKIT_API_KEY`
   - `LIVEKIT_API_SECRET`
5. Reinicia el servidor de desarrollo (`npm run dev`) después de guardar `.env.local`.

**Si ves `supabaseKey is required`:** el proceso que ejecutas **no tiene cargada** la anon key. Revisa el archivo, el nombre de las variables y que no haya espacios raros al pegar.

---

## 2. Producción — Vercel (proyecto de `live.gopocket.com.mx`)

### 2.1 Supabase (Auth + datos)

- `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY` deben ser del **mismo proyecto** donde los usuarios inician sesión (Auth central).
- Si el live usa proyecto **Live** aparte:
  - `SUPABASE_URL_LIVE` + `SUPABASE_SERVICE_ROLE_KEY_LIVE` deben ser del **proyecto Live** (service role de ese proyecto, no mezclar con otro).

### 2.2 LiveKit (streaming)

Sin estas tres variables **correctas** en **Production**, el servidor no puede emitir tokens válidos:

- `LIVEKIT_URL`
- `LIVEKIT_API_KEY`
- `LIVEKIT_API_SECRET`

Cópialas del dashboard de LiveKit (o del despliegue anterior que funcionaba). Sin ellas o con valores vacíos suele aparecer **`Invalid API key`** al crear sesión o conectar.

### 2.3 Bridge (pocket-app / marketplace → Live, **sin JWT de usuario**)

- `BRIDGE_SECRET`: **mismo valor** en Vercel del proyecto **Live** y del servidor que llama (pocket-app). En **producción** debe tener **≥ 32 caracteres**.
- Endpoints (firma HMAC-SHA256 del **body JSON crudo** UTF-8, header `x-bridge-signature`; opcional `x-bridge-client`):
  - `POST /api/bridge/live/sessions-overview` — body `{}` o `{"limit":300}`
  - `POST /api/bridge/live/end-session` — body `{"session_id":"<uuid>","broadcast_secs"?:n}`
- Opcional: `BRIDGE_INBOUND_ALLOWED_CLIENTS=gopocket-app` (lista separada por comas). Si la defines, el header `x-bridge-client` debe coincidir.
- Scripts de prueba: `scripts/list-live-sessions-bridge.mjs`, `scripts/end-live-via-bridge.mjs` (variable `BRIDGE_CLIENT_ID` si usas allowlist).

Si usas `BRIDGE_SECRET` u otras claves compartidas, en Vercel no dupliques el nombre: **edita** la variable existente.

### 2.4 Tras cualquier cambio de variables

- Haz **redeploy** del proyecto en Vercel (Producción). Las variables nuevas no aplican a despliegues viejos hasta redeploy.

En este repo el comando canónico es: `npm run deploy` (ver también `docs/DEPLOY_VERCEL.md`).

---

## 3. Cómo saber qué falla (sin adivinar)

1. Abre **DevTools → Red** en el navegador.
2. Pulsa ir en vivo y mira:
   - **`POST /api`** — creación de sesión en Supabase (auth + insert).
   - **`GET /api/token?room=...&host=true`** — token LiveKit.
3. Revisa el **código HTTP** y el **JSON** del cuerpo (`error`). No pegues claves secretas en chats públicos.

---

## 4. Qué **no** suele ser el problema

- **Falta de tablas** en Supabase: normalmente el error habla de `relation … does not exist` o similar, no de «Invalid API key».
- El mensaje **`Invalid API key`** en la preview suele venir del **texto de error** que devuelve Supabase o LiveKit; la UI solo hace `alert` de ese mensaje. La solución es **alinear variables** en Vercel (y redeploy), no cambiar tablas al azar.

---

## 5. Checklist rápido antes de dar por bueno el entorno

- [ ] `.env.local` completo para desarrollo local  
- [ ] En Vercel Production: Supabase URL + anon alineados con Auth  
- [ ] En Vercel Production: URL Live + service role Live (si aplica proyecto aparte)  
- [ ] En Vercel Production: las tres variables LiveKit  
- [ ] Redeploy después de cambiar variables  
- [ ] Prueba `/live/preview` → crear sesión sin alert de error  

---

*Documento orientado a operaciones; si cambias nombres de variables en código, actualiza esta lista en el mismo archivo.*
