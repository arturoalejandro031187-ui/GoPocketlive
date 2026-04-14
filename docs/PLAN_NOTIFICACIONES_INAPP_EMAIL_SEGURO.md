# Plan seguro: notificaciones in-app + Web Push (PWA) + email (Resend)

Plan para cubrir **acontecimientos importantes** sin romper el código existente, con **rollback claro** y posibilidad de **añadir tipos nuevos** sin rediseñar todo. **Tres canales desde la Fase 1**, en este orden en `emitNotification()`: **in-app → Web Push → email (outbox)**. El push es el que **llega al celular sin abrir la web** (sobre todo en Android; en iOS requiere PWA añadida a inicio en versiones recientes — documentar en QA).

**Estado actual en el repo (referencia)**

- Tabla **`notifications`** (y **`business_notifications`** para negocios) usada por componentes con campos como `title`, `body`, `type`, `kind`, `link_to`, `data`, `is_read`.
- `app/api/live/notify-followers/route.ts` ya usa **`RESEND_API_KEY`** y batch a Resend; fallback insert a `notifications` si no hay Resend.
- Paquete **`resend`** en `package.json` (opción alternativa a `fetch` directo).

**Respaldos antes de tocar código**

1. Copiar a `docs/backups/notificaciones-YYYYMMDD/` los archivos que se modifiquen (API routes, componentes de campana, cualquier `lib/notifications/*` nuevo si se edita algo existente).
2. Migraciones SQL **solo aditivas** (nuevas tablas/columnas con `IF NOT EXISTS` donde aplique); **no** borrar columnas usadas por la UI en la misma release.
3. Variable de entorno **`NOTIFICATIONS_PIPELINE_ENABLED`** (u homónimo) en Vercel: si está en `false`, el emisor solo escribe in-app o solo loguea, según fase acordada, para rollback operativo sin redeploy de código.

---

## 1. Catálogo canónico de eventos (lista unificada)

Tu lista original tenía **duplicados**; aquí va un solo catálogo extensible. Los **`kind` siempre en inglés** (`snake_case`): evita acentos en queries, logs y payloads; el texto visible va en `title`/`body` en español.

| ID `kind` (propuesta) | Descripción | Destinatario |
|------------------------|-------------|--------------|
| `social_follow` | Alguien te sigue | Tú |
| `social_post_like` | Me gusta a tu post/publicación | Autor del post |
| `social_comment_like` | Me gusta a tu comentario | Autor del comentario |
| `gift_received` | Te enviaron un regalo (payload: motivo, post vs live, ids) | Receptor |
| `gifts_ready_withdraw` | Ya puedes retirar tus regalos | Usuario con saldo liberable |
| `live_started_following` | Un creador **a quien sigues** inició live (todos los seguidores; el caso “solo mutuo” deja fuera al fan típico) | Seguidores del host |
| `live_ended_replay_available` | El live terminó y el **replay** ya está disponible (p. ej. en R2); alto engagement para quien no vio en vivo | Seguidores (o subset “no estuvo en vivo” si lo tenéis en datos) |
| `creator_content_published` | Creador que sigues: foto, live, reel o historia (subtipos en `data.content_type`) | Seguidores |
| `wallet_gocoins_success` | Recarga o compra exitosa de GoCoins | Comprador |
| `social_share_your_content` | Compartieron tu post, live o contenido tuyo | Autor |
| `social_mention_tag` | Te mencionaron o etiquetaron | Mencionado |
| `ads_campaign_published` | Publicidad aceptada y publicada | Anunciante |
| `ads_campaign_engagement` | Comentario, reacción o compartido en tu anuncio | Anunciante |
| `ads_campaign_ended` | Tu publicidad terminó | Anunciante |
| `dm_new_message` | Nuevo mensaje directo | Destinatario |
| `social_thread_activity` | Comentario o reacción en hilo donde tú ya participaste (incl. “con corazón” vía `data.reaction_type`) | **Máx. 5–10** participantes notificados por evento + **cooldown 30 min** por `(recipient_id, thread_id)`; sin esto un hilo de 50 comentarios dispara miles de notificaciones |

**Extensión:** tabla opcional `notification_kind_registry` o `lib/notifications/kinds.ts` versionado; nuevos `kind` sin migración de esquema de `notifications`.

**Preferencias por `kind`** (silenciar solo “likes”, etc.): **fase posterior**; no bloquea el MVP (toggles push/email globales en §3).

---

## 2. Arquitectura (no romper flujos actuales)

```
                    ┌─────────────────────┐
  Evento de negocio │ API / Server Action │ DB trigger (opcional, fase 2)
  (follow, like,…)  └──────────┬──────────┘
                               │
                               ▼
                  ┌────────────────────────────────────┐
                  │ emitNotification(kind, userId, data)│
                  │  1) insert notifications (in-app) │ siempre
                  │  2) Web Push si push habilitado      │ ver push_subscriptions
                  │  3) encola notification_email_outbox │ si email habilitado
                  └──────────┬───────────────────────────┘
                             │
        ┌────────────────────┼────────────────────┐
        ▼                    ▼                    ▼
 public.notifications   Push API          notification_email_outbox
 (+ RLS)                (web-push+VAPID)    → cron/worker → Resend
```

**Principios**

1. **Un solo módulo emisor** (`lib/notifications/emit.ts` o similar) llamado desde puntos de negocio **después** de que la transacción principal haya tenido éxito.
2. **Orden fijo**: **in-app → push → email**. In-app siempre se escribe (historial en app). Push y email respetan **`notification_channel_settings`** (§3).
3. **Fallos aislados**: si falla push o Resend, in-app (y lo que sí haya funcionado) sigue valiendo.
4. **Email asíncrono**: solo **encola** outbox; nunca bloquear la respuesta HTTP del usuario por Resend.
5. **Push en servidor**: usar **`web-push`** (o equivalente) con claves **VAPID** en variables de entorno (`VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`); nunca la private en el cliente.
6. **Preferencias por `kind`** (`notification_preferences`): fase posterior; el MVP usa solo **toggles globales** (push / email).

---

## 3. Base de datos (migraciones seguras)

**Fase A — MVP de canales (tablas nuevas, aditivas)**

- `push_subscriptions`  
  - `id`, `user_id` (FK a `auth.users` / `profiles` según convención del proyecto), `endpoint` (text; unique razonable `(user_id, endpoint)` o solo `endpoint`), `p256dh`, `auth` (secretos de la suscripción Web Push), `device_label` nullable, `user_agent` nullable, `created_at`, `updated_at`  
  - Varios dispositivos por usuario; en envío, borrar filas con respuesta **410 Gone**.

- `notification_channel_settings` (toggles globales)  
  - `user_id` PK/unique, `push_enabled` boolean default true, `email_enabled` boolean default true, `updated_at`  
  - **In-app no se apaga**: no hay flag; siempre se inserta en `notifications`. `emitNotification` omite push/outbox si el flag correspondiente es false.

- `notification_email_outbox`  
  - `id`, `user_id`, `notification_id` nullable, `kind`, `payload` jsonb, `status` (`pending`/`sent`/`failed`), `attempts`, `last_error`, `created_at`, `sent_at`  
  - Índice parcial `where status = 'pending'` para el worker/cron que envía.

**Limpieza del outbox (obligatorio desde el diseño, no “cuando crezca”)**

- Tras marcar `sent` (y opcionalmente `failed` definitivo), un **cron** (p. ej. diario) **borra o archiva** filas antiguas: ventana **7–30 días** según auditoría/legal. Sin esto la tabla crece sin límite.
- Alternativa: particionar por mes o tabla `notification_email_outbox_archive`; para MVP basta **DELETE** de `sent` más viejas que N días.

**Fase “preferencias por `kind`” — cuando ya haya volumen y quejas**

- `notification_preferences` (`user_id`, `kind`, …): **después** del MVP; no sustituye los toggles globales, los refina por tipo de evento.

**Fase B — Solo si hace falta**

- Columnas opcionales en `notifications`: `email_sent_at`, `channels` jsonb — **solo** si necesitáis trazabilidad sin outbox; preferible outbox para no tocar filas leídas por muchos clientes.

**RLS**

- `notifications`: alinear con políticas ya existentes en producción (no relajar anon).
- `push_subscriptions` y `notification_channel_settings`: usuario solo CRUD de **sus** filas / su fila.

---

## 3bis. PWA + Web Push (Fase 1, mismo sprint que el emisor)

Objetivo: **instalable** + **push real** sin romper Next: SW **mínimo** (sin cachear rutas de la app).

| Pieza | Qué hacer |
|-------|-----------|
| **manifest** | `manifest.json` (o ruta Next que lo sirva) + **iconos** 192/512 + `theme_color`, `display`, `start_url` |
| **Meta** | En layout raíz: `theme-color`, `apple-mobile-web-app-capable`, icons apple-touch |
| **Service Worker** | **Solo** `push` y `notificationclick` (abrir URL del payload); **no** `fetch` cache, **no** precache de `/_next/*` (evita el clásico “sitio viejo pegado”). Registrar desde un componente cliente tras interacción del usuario donde proceda. |
| **Claves VAPID** | Generar par; **public** al cliente para suscribirse; **private** solo en servidor (envío). |
| **API** | `POST /api/notifications/push/subscribe` (guarda fila), `DELETE` o `POST unsubscribe` (borra por endpoint o id), autenticados con sesión. |
| **Dashboard** | Botón **“Activar notificaciones”** → `Notification.requestPermission()` → `pushManager.subscribe` → guardar en `push_subscriptions`. Botón **“Desactivar”** → `unsubscribe` + borrar filas + opcional `push_enabled = false` en settings. |
| **`emitNotification`** | Tras insert in-app: si `push_enabled`, leer suscripciones del `user_id`, enviar payload compacto (`title`, `body`, `url`); errores 410 → delete subscription. |

**iOS:** Web Push en Safari mejoró con el tiempo; asumir pruebas en **iPhone con “Añadir a pantalla de inicio”** y documentar versión mínima según Apple vigente. Android Chrome suele ser el camino feliz.

---

## 4. Email con Resend (integración segura)

- **Reutilizar** patrón de `notify-followers` (batch, `RESEND_API_KEY`) o el SDK `resend` con **from verificado** (`RESEND_FROM_EMAIL`).
- **Plantillas**: HTML mínimo por `kind` o una plantilla base + bloque de cuerpo desde `data`.
- **Límite de tasa**: Resend tiene cupos; batch + cola; no un email por like masivo sin debounce (ver §6).
- **Baja / preferencias**: pantalla dashboard con toggle **email** (y push); pie de email con enlace a esa pantalla; preferencias **por `kind`** más adelante.
- **Privacidad**: no incluir datos sensibles innecesarios en el cuerpo del email.

---

## 5. Enganches por evento (mapa de implementación incremental)

Cada fila = “dónde tocar después”, **sin** obligar un solo PR gigante.

| Evento | Dónde enganchar (orientativo) |
|--------|-------------------------------|
| Follow | `app/api/follow/route.ts` (POST), y/o `app/api/social/follows` si aplica |
| Like post/comentario | APIs de `social/reactions`, posts, comments |
| Regalo + contexto | `app/api/social/post-gifts`, APIs de regalos en live si existen |
| Regalos retirables | Tras liberación en wallet / cron existente |
| Live inicio (seguidores) | Tras `live_sessions` → live; `notify-followers` + in-app unificados vía `live_started_following` |
| Replay listo | Cuando el pipeline marque replay en R2 (o equivalente): `live_ended_replay_available` |
| Contenido creador | Tras insert stories/posts/live session public |
| GoCoins | `app/api/wallet/gocoins/purchase` y recargas relacionadas |
| Compartir | API o acción que registre share |
| Mención/etiqueta | Parser al publicar comentario/post |
| Publicidad | Rutas `api/ads/*` o tablas de campañas cuando cambien estado |
| Fin publicidad | Cron o update de campaña a `ended` |
| Mensaje DM | `app/api/dm/conversations/.../messages` |
| Actividad en hilo | Al insertar comentario/reacción: buscar otros participantes |

**Orden recomendado de desarrollo (menor riesgo)**

1. Migraciones: `notification_email_outbox` + `push_subscriptions` + `notification_channel_settings` + cron **purgado** outbox.
2. PWA: manifest + iconos + meta; **SW mínimo** (push + notificationclick); registrar SW; VAPID en env.
3. APIs subscribe/unsubscribe + pantalla dashboard (**toggle push**, **toggle email**; in-app sin toggle).
4. Módulo `emitNotification` (orden **in-app → push → outbox**) con flags y flag global `NOTIFICATIONS_PIPELINE_ENABLED`.
5. Worker outbox → Resend.
6. Conectar **2–3** `kind` de alto valor (`gift_received`, `dm_new_message`, `live_started_following`).
7. Ampliar `kind` + pruebas carga; **`live_ended_replay_available`** cuando replay esté acoplado; **`notification_preferences`** por `kind` al final.

---

## 6. Anti-spam y deduplicación

- **Debounce** por `(recipient_id, kind, target_id)` en ventana de tiempo (ej. 5–15 min) para likes/reacciones.
- **Agregación** opcional: “5 personas reaccionaron a tu post” en lugar de 5 filas.
- **`social_thread_activity`**: **cap duro 5–10** destinatarios por evento (p. ej. últimos participantes por `updated_at`); **cooldown 30 min** por usuario e hilo; excluir autor del nuevo comentario/reacción.

---

## 7. Rollback y “no retroceder” de forma segura

| Escenario | Acción |
|-----------|--------|
| Emails molestos / errores Resend | `NOTIFICATIONS_PIPELINE_ENABLED=false` o desactivar solo `channel_email` en preferencias por defecto |
| Bug en emisor | Flag + revertir último commit del emisor; datos en `notifications` pueden quedarse (solo ruido) |
| Migración mala | Restaurar backup SQL de pre-migración; migraciones idempotentes reducen riesgo |
| UI rota | Los componentes ya leen `notifications`; no cambiar nombres de columnas existentes sin compat |

**Checklist pre-producción**

- [ ] RLS probado con usuario de prueba.
- [ ] Resend dominio verificado; no usar dominios sin SPF/DKIM.
- [ ] Volumen: prueba de 100 inserts in-app + 10 emails batch.
- [ ] Push: VAPID en prod; prueba en Android + iPhone (PWA a inicio si aplica).
- [ ] `live.gopocket.com.mx` y previews en redirects si los emails llevan enlaces.

---

## 8. Resumen ejecutivo

- **Es posible** cubrir todos los eventos (catálogo §1) con **tres canales desde el MVP**: in-app + **Web Push (PWA)** + email Resend, orden **in-app → push → email** en `emitNotification()`.
- **Dificultad**: media-alta en el primer sprint (VAPID + SW sin cache + iOS QA); el riesgo de romper el sitio baja con **SW mínimo**, **emit centralizado** y **flags**.
- **Toggles MVP**: push global, email global; in-app siempre; preferencias **por `kind`** después.

**Última actualización:** Web Push y PWA **dentro de Fase 1**; toggles globales; orden de canales; outbox purgado; resto de revisiones previas (`live_started_following`, replay, thread cap/cooldown, `kind` en inglés).
