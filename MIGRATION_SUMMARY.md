# 🛸 Reporte de Migración y Desacoplamiento: GoPocket Live

Este documento resume la transición técnica de GoPocket Live a una infraestructura aislada (Standalone), permitiendo que la plataforma de streaming opere independientemente del marketplace central para mayor escalabilidad y seguridad.

---

## 🏛️ Nueva Arquitectura

Se ha implementado un sistema **Dual-Project**:
1.  **Proyecto Central (GoPocket Core)**: Gestiona la autenticación, perfiles maestros y monedero principal (PocketCash).
2.  **Proyecto Live (Standalone)**: Gestiona sesiones en vivo, chat, juegos (Lotería, Bingo, Rifas), encuestas y estado en tiempo real.

---

## 🛠️ Cambios Realizados

### 1. Base de Datos (Supabase Standalone)
Se han migrado y configurado las siguientes tablas en el nuevo proyecto (`uswmgucdgmdvpyxowjwk`):
- **Core**: `live_sessions`, `live_chat_messages`, `wallets`.
- **Juegos**: `live_loteria_status`, `live_loteria_players`, `live_bingo_status`, `live_bingo_players`, `live_rifas_tickets`.
- **Herramientas**: `live_qa_items`, `live_polls`, `live_poll_votes`.
- **Mirroring**: Sistema `MirrorBridge` para replicar perfiles y saldos desde el Proyecto Central al Proyecto Live en cada transacción o inicio de sesión.

### 2. Proyecto Central (Auth / Marketplace)
- **Ajuste de Perfiles**: Se amplió la columna `nickname` en `public.profiles` de `varchar` a `text` para soportar nombres largos sin errores de truncado durante la sincronización.

### 3. Frontend (Next.js / Live Room)
- **Multi-Client Setup**: Configuración de `supabaseLive` y `supabaseLiveDataAdmin` para separar el tráfico entre proyectos.
- **Alineación Realtime**:
    - `page.tsx` y `MasterclassToolbar.tsx` ahora usan el cliente Live para Chat, Slides, QA, Encuestas y estado de Rifas.
    - El seguimiento de usuarios (`follows`) y el catálogo de productos (`listings`) se mantienen conectados al **Proyecto Central** (Marketplace Core).

---

## 📋 Pendientes para Producción (Checklist)

Para que el despliegue en Vercel sea exitoso, debes completar los siguientes pasos manuales:

### 1. Variables de Entorno (Vercel Settings)
Debes agregar estas variables en tu proyecto de Vercel (copia los valores desde tu `.env.local`):
- `NEXT_PUBLIC_SUPABASE_URL_LIVE`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY_LIVE`
- `SUPABASE_SERVICE_ROLE_KEY_LIVE`
- `SUPABASE_URL_LIVE`
- `NEXT_PUBLIC_LIVEKIT_URL`
- `NEXT_PUBLIC_APP_URL` (URL pública de tu sala live)
- `CONEKTA_PRIVATE_KEY` / `BRIDGE_SECRET`

### 2. Redirecciones (Supabase Central)
- En el panel de **Supabase Central -> Authentication -> URL Configuration**, agrega `live.gopocket.com.mx` (y tus subdominios de producción) a la lista de **Redirect URLs** permitidas.

### 3. Webhooks (Conekta)
- Asegúrate de que el Webhook de Conekta apunte a la nueva URL de producción: `https://[tu-dominio]/api/webhooks/conekta`.

---

## 🧪 Pruebas de Calidad Realizadas
- [x] **Paridad de Esquema**: Todas las tablas de juego están creadas y con RLS habilitado.
- [x] **Realtime Standing**: Los canales de sincronización de sala están configurados para el nuevo servidor.
- [x] **Seguridad**: Eliminación de restricciones de llaves foráneas (`profiles_id_fkey`) en el proyecto Live para permitir el mirroring de perfiles externos.

---
**Reporte generado por: Antigravity - The Architect (GoPocket Engineers)**
