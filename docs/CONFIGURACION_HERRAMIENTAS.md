# Configuración de herramientas — GoPocket Live

Guía para dejar **desarrollo local**, **Supabase**, **Vercel**, **LiveKit**, **almacenamiento** y **pagos** alineados con lo que espera este repositorio. Las herramientas no se “desconfiguran” solas: lo crítico es que **las mismas variables** existan en **`.env.local`** (local) y en el **proyecto de Vercel** (producción/preview) tras una migración de base de datos.

---

## 1. Requisitos en tu máquina

| Herramienta | Uso en el proyecto |
|-------------|-------------------|
| **Node.js** (LTS recomendado) | Ejecutar Next.js, scripts de migración |
| **npm** | `npm install`, `npm run dev`, `npm run build`, `npm run deploy` |
| **Git** | Control de versiones del código (no sustituye a Vercel CLI para producción) |

Instalación típica: [Node.js](https://nodejs.org/) (incluye npm).

---

## 2. Variables de entorno (base de todo)

1. Copia el ejemplo del repo:
   - Desde la raíz del proyecto: copia **`.env.example`** → **`.env.local`**.
2. Rellena valores reales (nunca subas `.env.local` a Git; está ignorado).
3. Para **build local** que imite producción, el proyecto puede cargar **`.env.production.local`** (ver `next.config.mjs`). En Vercel, las variables se configuran en el dashboard del proyecto.

**Referencia de variables** (resumen; la lista completa está en `.env.example`):

- **Supabase principal** — auth compartido y datos: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- **Supabase Live** — tablas de lives (`live_sessions`, etc.): `NEXT_PUBLIC_SUPABASE_URL_LIVE`, `NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE`, `SUPABASE_URL_LIVE`, `SUPABASE_SERVICE_ROLE_KEY_LIVE`.
- **LiveKit** — el código del servidor usa **`LIVEKIT_URL`**, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` (URL tipo `wss://...`). Si en `.env.example` aparece `NEXT_PUBLIC_LIVEKIT_URL`, alinea con lo que uses en Vercel; lo que consumen las rutas API es **`LIVEKIT_URL`**.
- **Resend** — `RESEND_API_KEY`.
- **Conekta** — `CONEKTA_PRIVATE_KEY`, `CONEKTA_WEBHOOK_PUBLIC_KEY`, `NEXT_PUBLIC_APP_URL`.
- **Cloudflare R2** — `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`, `NEXT_PUBLIC_R2_PUBLIC_URL`.

Tras **migrar SQL** a otro proyecto Supabase: **vuelve a pegar las nuevas URL y keys** en `.env.local` y en Vercel; el código no cambia, pero debe apuntar al proyecto correcto.

---

## 3. Supabase (dos proyectos)

Este repo está pensado para:

1. **Proyecto principal** — usuarios y JWT de login.
2. **Proyecto Live** — datos de sesiones en vivo; el cliente usa anon keys distintas según el módulo (`lib/supabase/multi-client.ts`).

**Qué configurar en cada proyecto (dashboard Supabase):**

- **URL del sitio y redirects** (Authentication → URL configuration): incluye el dominio donde corre la app, por ejemplo `https://live.gopocket.com.mx` y rutas de callback si usas magic link / OAuth (`/auth/callback`, etc.).
- **Esquema y RLS**: las migraciones SQL deben dejar las mismas tablas/columnas que usa el código, más políticas RLS; si solo restauras datos pero no políticas, las APIs pueden fallar con “permission denied”.
- **Service role**: solo en servidor (Vercel / `.env.local`); nunca en el cliente.

**Migración de datos hacia la DB Live** (scripts del repo):

```bash
npm run migrate:live
```

Eso ejecuta validación de claves y migración de perfiles y sesiones (`scripts/migrate-live.mjs` → `test-keys.mjs`, `migrate-profiles.mjs`, `migrate-sessions.mjs`). Requiere las variables de ambos Supabase cargadas en el entorno.

---

## 4. Vercel (deploy y variables)

### 4.1 Comandos canónicos

| Objetivo | Comando |
|----------|---------|
| Producción | `npm run deploy` |
| Preview | `npm run deploy:preview` |

Equivale a usar la CLI de Vercel con `--prod` o preview. **No asumas** que un `git push` despliega lo último; en este proyecto se usa la CLI de forma explícita.

Requisito: **`vercel login`** al menos una vez en la máquina.

### 4.2 Carpeta canónica (C: vs D:)

Si trabajas en **C:** pero ejecutas comandos desde una copia en **D:**, el script `scripts/deploy-vercel.mjs` puede subir la carpeta equivocada. Soluciones (detalle en `docs/DEPLOY_VERCEL.md`):

- Crear **`deploy-canonical-root.txt`** en la raíz con una línea: la ruta absoluta al proyecto en **C:**, o  
- Definir **`GOPOCKET_LIVE_ROOT`** con esa ruta antes del deploy.

### 4.3 Variables en el dashboard de Vercel

Deben coincidir con producción: mismas claves que en `.env.local` / `.env.production`, especialmente todas las `NEXT_PUBLIC_*` y las secretas (`SUPABASE_SERVICE_ROLE_KEY`, `LIVEKIT_*`, `R2_*`, etc.). Tras cambiar variables, **vuelve a desplegar** para que el build las incorpore.

---

## 5. LiveKit

- Servidor self-hosted o cloud: necesitas **`LIVEKIT_URL`** (WebSocket), **`LIVEKIT_API_KEY`** y **`LIVEKIT_API_SECRET`**.
- Las rutas bajo `app/api/` (tokens, egress, cámara, etc.) leen **`LIVEKIT_URL`**, no `NEXT_PUBLIC_LIVEKIT_URL`.
- El cliente obtiene la URL del servidor vía API (no depende solo de una variable pública mal nombrada).

Comprueba firewall, TURN y que el dominio resuelva igual en producción que en desarrollo si pruebas desde otro origen.

---

## 6. Cloudflare R2

- Crea bucket, claves de API con permiso al bucket y dominio público o worker si usas URL personalizada.
- **`NEXT_PUBLIC_R2_PUBLIC_URL`** debe ser la base pública desde la que se sirven imágenes/recursos; sin eso, fallos al cargar assets o URLs rotas en el live.

---

## 7. Resend y Conekta

- **Resend**: API key en dashboard; úsala solo en servidor.
- **Conekta**: clave privada para crear cargos; clave pública del webhook para verificar firmas. **`NEXT_PUBLIC_APP_URL`** debe ser la URL base correcta (redirects y webhooks).

---

## 8. Cursor / VS Code

- Opcional: en `.vscode/settings.json` puede haber referencias a proyectos (por ejemplo asistentes). No afecta al runtime de la app.
- Reglas del repo en `.cursor/rules/` (deploy Vercel, etc.) son recordatorios para el equipo; no sustituyen configurar env y Vercel.

---

## 9. Checklist tras migrar base de datos o crear proyecto nuevo

1. **Variables**: actualizar `.env.local` y **Vercel** (todas las URLs y keys de Supabase principal + Live).
2. **Auth**: URLs permitidas y redirect en Supabase para cada dominio (`live.*`, etc.).
3. **Esquema**: migraciones aplicadas; RLS y funciones igual que en el entorno que funcionaba.
4. **Datos**: si aplica, `npm run migrate:live` o scripts de migración que uses.
5. **Prueba**: `npm run build` local; login en el dominio correcto; abrir un live y comprobar `/api/live/access` y sesión.

---

## 10. Documentación relacionada en el repo

- **`README.md`** — arquitectura de lives, LiveKit, HLS, deploy.
- **`docs/DEPLOY_VERCEL.md`** — carpeta canónica y CLI.
- **`.env.example`** — lista de variables con comentarios.

Si algo “deja de funcionar” solo tras migrar SQL, en la práctica suele ser **URL/key incorrecta**, **esquema incompleto** o **RLS**, no un IDE “desconfigurado”.
