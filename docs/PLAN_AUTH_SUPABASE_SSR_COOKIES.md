# Plan seguro: sesión Supabase con cookies (`@supabase/ssr`) y Next.js App Router

Este documento describe un **plan por fases** para migrar la autenticación de GoPocket Live desde el patrón antiguo (**`@supabase/supabase-js` + `localStorage` + OAuth implícito**) hacia **`@supabase/ssr` + cookies + capa Edge de Next** (en este repo Next 16: **`proxy.ts`**, no `middleware.ts` si ya existe `proxy.ts`). **Implementación base aplicada en el código** (cliente browser, `proxy.ts`, callback PKCE, respaldos en `docs/backups/auth-ssr-migration-20260411/`).

**Documentos relacionados**

- `docs/POCKETCASH_INTEGRACION.md` — contrato bridge, `BRIDGE_SECRET`, variables.
- `docs/CHECKLIST_ENV_Y_LIVE.md` — entornos Supabase Live vs Auth.
- `docs/DEPLOY_VERCEL.md` — despliegue solo con Vercel CLI (`npm run deploy` / preview).

---

## 1. Contexto del repo hoy (resumen)

| Pieza | Ubicación / comportamiento |
|-------|----------------------------|
| Cliente navegador | `lib/supabase/client.ts`: **`createBrowserClient`** (`@supabase/ssr`), **PKCE**, sesión en **cookies** (con `proxy.ts`). |
| Live opcional | `lib/supabase/multi-client.ts`: segundo cliente si `NEXT_PUBLIC_SUPABASE_URL_LIVE` difiere; misma sesión JWT si es el mismo proyecto. |
| Callback OAuth | `app/auth/callback/page.tsx`: PKCE (`?code=`), errores OAuth en query, `onAuthStateChange` + redirect. |
| Login | `app/login/page.tsx`: email/contraseña + `signInWithOAuth` (Google) → callback con `redirectTo`. |
| Refresco extra | `components/SessionWatcher.tsx`: intervalo ~60 s y `refreshSession` si el token expira pronto. |
| Edge Next (sesión) | **`proxy.ts`** en la raíz: `createServerClient` + `getUser()` + `matcher` (Next 16 no permite `middleware.ts` junto a `proxy.ts`). |
| APIs y PocketCash | El cliente suele enviar **`Authorization: Bearer`** desde `getSession()`. Bridge: `app/api/bridge/**`, `lib/bridge/wallet.ts`; monedero: `app/api/dashboard/monedero`, compras GoCoins, regalos, etc. |

**Conclusión:** el cambio es **sustituir la capa de sesión del navegador + refresco en Edge (`proxy.ts`) + callback/OAuth PKCE**, sin rehacer pantallas de negocio.

---

## 2. Objetivos y no-objetivos

### Objetivos

- Reducir pérdida de sesión en **móviles / PWA** (Safari, Chrome) al alinear con **cookies + refresco en navegación** (middleware).
- Mantener **login email + Google** y redirects a dashboard/live/mensajes.
- **No romper** llamadas que dependen de **JWT válido** hacia APIs y **PocketCash bridge** (mismo contrato Bearer mientras el cliente tenga sesión).

### No-objetivos (en la primera entrega)

- No reescribir lógica de **ledger**, **Conekta webhooks**, ni contratos **bridge** PocketCash.
- No publicar app en **Google Play** (independiente de este plan).
- No cambiar reglas de negocio de **GoCoins** / regalos salvo bugs detectados en prueba.

---

## 3. Fase 0 — Inventario y acuerdos (sin código o mínimo)

**Duración orientativa:** 1–2 días.

| Tarea | Resultado esperado |
|-------|---------------------|
| Listar **URLs** definitivas: producción (`live.gopocket.com.mx`), **previews** Vercel (`*.vercel.app`), cualquier otro host GoPocket | Entrada en **Supabase Dashboard → Authentication → URL Configuration** (Site URL + Redirect URLs). |
| Confirmar **uno o dos** proyectos Supabase (Auth vs Live) según `CHECKLIST_ENV_Y_LIVE.md` | Saber si hay **una** cookie de sesión o escenarios con **dos** orígenes. |
| Releer `POCKETCASH_INTEGRACION.md` | Checklist bridge intacto tras auth. |
| Listar rutas críticas post-login | Dashboard, monedero, pagos/GoCoins, live `/live/[id]`, mensajes, negocio. |
| Definir **ventana de deploy** (evitar mismo día que un release grande de pagos si es posible) | Menor estrés operativo. |

**Entregable:** tabla con URLs + captura o nota de variables críticas (sin pegar secretos en el doc).

---

## 4. Fase 1 — `proxy.ts` / middleware raíz (riesgo bajo si el `matcher` es acotado)

**Duración orientativa:** 0.5–1 día + pruebas.

1. En **Next.js 16** con `proxy.ts` ya presente: implementar el refresco en **`proxy.ts`** (no añadir `middleware.ts`; Next falla si coexisten). En proyectos sin `proxy.ts`, usar **`middleware.ts`** en la raíz, misma lógica. Guía: [Supabase + Next.js App Router](https://supabase.com/docs/guides/auth/server-side/nextjs).
2. Usar `createServerClient` de `@supabase/ssr` con las cookies del **request/response** del proxy para **leer/refrescar** la sesión y **escribir** `Set-Cookie`.
3. Definir **`matcher`** de forma **restrictiva**:
   - Incluir rutas que necesitan sesión estable (p. ej. `/dashboard/:path*`, `/mensajes/:path*`, `/live/:path*`, `/negocio/:path*`, etc.).
   - **Excluir** estáticos, `_next/image`, favicon, y valorar excluir **todas** las `app/api/*` si la guía y el rendimiento lo aconsejan (menos invocaciones Edge).

**Riesgos:** matcher demasiado amplio → latencia o coste Edge; demasiado estrecho → alguna ruta no refresca sesión.

**Mitigación:** probar en **preview** navegación entre 10–15 URLs típicas; revisar logs Vercel si hay timeouts.

**Nota PocketCash:** esta fase **no** cambia cómo el cliente pide `/api/bridge/wallet/balance`; solo prepara el terreno para cookies.

---

## 5. Fase 2 — Cliente browser `@supabase/ssr` + callback PKCE (riesgo medio–alto)

**Duración orientativa:** 1–3 días + pruebas fuertes en móvil.

1. **`lib/supabase/client.ts`**
   - Sustituir `createClient` por **`createBrowserClient`** (`@supabase/ssr`) con las mismas `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
   - **Eliminar** `flowType: 'implicit'` y alinear con **PKCE** según documentación vigente.
   - Revisar si el `storage` custom a `localStorage` debe desaparecer (el paquete SSR orquesta cookies con el middleware).

2. **`lib/supabase/multi-client.ts`**
   - Alinear `supabaseAuth` / `supabaseLive` con el mismo patrón; si Live es **otro proyecto**, documentar cookies **por dominio** (no mezclar sesiones).

3. **`app/auth/callback/page.tsx` (y si aplica route handler)**
   - Adaptar al flujo **código + cookies** (dejar de depender solo del hash implícito).
   - Mantener parámetros `redirectTo` / `next` compatibles con `login` y enlaces externos.

4. **`app/login/page.tsx`**, **`app/register/page.tsx`**, **`components/AuthModal.tsx`**
   - Verificar `redirectTo` absoluto en OAuth y que coincida con Redirect URLs en Supabase.

**Riesgos:** OAuth Google roto; bucles de redirect; iOS Safari comportamiento distinto.

**Mitigación:** probar en **dispositivos reales** iOS + Android; añadir **todas** las URLs de preview en Supabase antes de probar previews.

**PocketCash / bridge:** las rutas siguen recibiendo **Bearer** desde el cliente; lo crítico es que **`getSession()`** siga devolviendo sesión tras navegación. Probar explícitamente:
- `GET /api/dashboard/monedero` (o la ruta que use el monedero).
- `GET /api/bridge/wallet/balance` desde sesión logada (p. ej. desde página live o monedero).

---

## 6. Fase 3 — Limpieza y alineación

**Duración orientativa:** 0.5–1 día.

1. **`components/SessionWatcher.tsx`**: valorar **simplificar** o eliminar lógica duplicada con middleware (evitar doble `refreshSession` agresivo).
2. **Impersonación** (`components/ImpersonationProvider.tsx`, cookies propias): revisar que **nombres y paths** de cookies no entren en conflicto con las de Supabase.
3. **Server Components** (opcional): introducir `lib/supabase/server.ts` con `createServerClient` solo donde aporte valor claro (no obligatorio el día 1).

---

## 7. Fase 4 — Despliegue y observación

1. **`npm run deploy:preview`** (Vercel CLI) y ejecutar **checklist de regresión** (sección 8).
2. Si OK: **`npm run deploy`** a producción (según `docs/DEPLOY_VERCEL.md`).
3. **24–48 h**: vigilar errores 401 en APIs, quejas de login, y flujos monedero/compra.

**Rollback:** `git revert` del merge + deploy; los usuarios pueden tener que **iniciar sesión una vez** tras volver atrás.

---

## 8. Checklist de regresión (mínimo obligatorio)

Marcar cada ítem en preview y repetir los críticos en producción tras deploy.

- [ ] Login **email + contraseña** → redirect esperado.
- [ ] Login **Google** → callback → redirect; probar en **Safari iOS** y **Chrome Android**.
- [ ] Abrir **dashboard** y **perfil** con sesión.
- [ ] **Monedero**: carga de datos (PocketCash / fallback Live según config).
- [ ] **Pagos / GoCoins**: flujo que use Bearer (sin error de sesión).
- [ ] **Live** (`/live/[id]` o sala): carga y si aplica **balance bridge**.
- [ ] **Mensajes** (`/mensajes`).
- [ ] Cerrar app / pestaña, volver a las **~12–24 h** (simulado o real) y comprobar sesión.
- [ ] **PWA** “Añadir a inicio” (opcional pero recomendado en iOS).

---

## 9. Matriz de riesgos: PocketCash y GoPocket

| Área | Riesgo si falla la migración | Mitigación |
|------|------------------------------|------------|
| **Bridge** (`/api/bridge/wallet/balance`, transacciones) | Sin JWT → mismo fallo que hoy “no autenticado” | Probar monedero + live tras login en preview |
| **Compras GoCoins** (`/api/wallet/gocoins/purchase`, etc.) | Idem | Flujo de compra pequeña en preview |
| **Regalos / post-gifts** | Idem | Donación/prueba controlada |
| **GoPocket (marca / dominios)** | OAuth redirect no permitido | Fase 0: todas las URLs en Supabase |
| **Conekta / webhooks** | No dependen de cookie de usuario en navegador | No tocar en este plan |

---

## 10. Criterios de “hecho”

- Checklist sección 8 **completo en preview** sin errores bloqueantes.
- Equipo alineado con **URLs** en Supabase y con **rollback** documentado.
- Producción desplegada y **sin pico** de errores de auth en las primeras 48 h.

---

## 11. Mantenimiento del documento

Al ejecutar el plan, actualizar este archivo con:

- Fecha de cada fase completada.
- Cambios relevantes en `matcher` del middleware.
- Cualquier decisión (p. ej. “Live mismo proyecto que Auth” / “dos proyectos”).

**Última actualización:** creación del documento (plan maestro; las fechas de ejecución se añaden al implementar).
