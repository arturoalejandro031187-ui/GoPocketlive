# Plan: Estudio de Radio — Live con Herramientas Profesionales

## Resumen ejecutivo

Convertir el live actual (basado en LiveKit + HLS) en un **estudio de radio en vivo** con ecualizadores funcionales, música de YouTube/Spotify, micrófonos nítidos, chat operativo, subida de audios, logos y un player de YouTube configurable (solo audio / video flotante redimensionable).

---

## 1. Estado actual vs. objetivo

| Componente | Estado actual | Objetivo |
|------------|---------------|----------|
| Ecualizador | Existe, corregido (AudioContext resume) | Funcional end-to-end, visible en estudio radio |
| YouTube | SyncedYouTubePlayer + FloatingYouTubePlayer | Modo solo-audio + ventana flotante con resize |
| Spotify | No existe | Integración viable (ver sección 4) |
| Micrófonos host/ espectadores | LiveKit + EQ pipeline | Claridad garantizada (compresión, limitador) |
| Chat | Supabase Realtime + live_chat_messages | Chat funcional y sincronizado |
| Subida audios | Soundboard con botones emoji, sin MP3 | Subida MP3 + reproducción en vivo |
| Logo/imágenes | WallpaperUploader (fondo) | Logo dedicado + fondos personalizados |

---

## 2. Arquitectura de sincronización

Todo el estado del estudio debe estar sincronizado host ↔ viewers mediante **HostStateBroadcaster** (ya existe) y canales Supabase.

### 2.1 Extensión de HostUIState

```typescript
interface HostUIState {
  // Existentes
  isWhiteboardOn, slideModeOn, showPDFReader, isScreenSharing, isYouTubeOn,
  youtubeVideoId, activeCameraIdentity, videoFilter, wallpaperUrl,
  currentSlideImageUrl, pdfUrl, pdfName, pdfPage, isYouTubeOnlyAudio,

  // Nuevos para estudio radio
  studioLogoUrl: string | null;           // Logo del programa
  soundboardAudios: { id: string; url: string; name: string }[];  // Audios subidos
  musicSource: 'youtube' | 'spotify' | 'none';
  spotifyTrackUri: string | null;         // Si aplica
  ytFloatSize: { w: number; h: number };  // Tamaño ventana YouTube flotante
  ytFloatPosition: { x: number; y: number };
}
```

### 2.2 Canales Supabase existentes a reutilizar

- `live_sync:${sessionId}` — broadcast genérico
- `live_chat:${sessionId}` — postgres_changes en `live_chat_messages`
- `session_updates:${sessionId}` — cambios en `live_sessions`

---

## 3. Fases de implementación

### Fase 1: Estabilización y EQ (1–2 sprints)

1. **Ecualizador en modo radio**
   - Garantizar que el EQ esté visible en `event_type === 'podcast'` o nuevo `event_type === 'radio'`.
   - Añadir presets “Radio AM”, “Radio FM” al `AudioEqualizer`.
   - Validar que `AudioTrackReplacer` aplique correctamente y que el contexto se resuma en interacción.

2. **Compresión/limitador suave**
   - Añadir un `DynamicsCompressorNode` en el pipeline del EQ para evitar picos y mejorar claridad.
   - Parámetros sugeridos: threshold -24 dB, ratio 4:1, attack 3 ms, release 100 ms.

3. **Chat funcional**
   - Verificar que `live_chat_messages` tenga RLS y que Realtime esté habilitado.
   - Añadir fallback de polling cada 3 s si Realtime falla (ya existe lógica similar).
   - Asegurar que el chat se muestre en modo radio/podcast con el mismo diseño que en otros eventos.

---

### Fase 2: YouTube mejorado (1 sprint)

4. **Modo solo audio**
   - `FloatingYouTubePlayer` ya tiene `onlyAudio`. Sincronizar `isYouTubeOnlyAudio` vía `HostStateBroadcaster`.
   - En modo solo audio: iframe con `?modestbranding=1` y dimensiones mínimas (ej. 1x1) o `display:none`, reproduciendo solo audio.
   - Alternativa: usar `youtube-dl`/`yt-dlp` en backend para extraer URL de audio y reproducir con `<audio>` (riesgo ToS; no recomendado en producción).

5. **Ventana flotante redimensionable**
   - Añadir controles de resize (esquinas/ bordes) al `FloatingYouTubePlayer`.
   - Persistir `ytFloatSize` y `ytFloatPosition` en estado del host y sincronizar.
   - Modo “expandir”: botón para pasar de PiP a pantalla completa o 80% del viewport.

6. **Sincronización play/pause**
   - Ya existe sync vía Supabase broadcast (`yt:play`, `yt:pause`). Verificar latencia y consistencia.
   - Sincronizar `currentTime` cada 5–10 s para evitar deriva entre host y viewers.

---

### Fase 3: Subida de audios y logos (1 sprint)

7. **Subida de MP3 / efectos**
   - API: `POST /api/upload` con `folder: soundboard/${sessionId}`.
   - Tabla `live_soundboard_audios`: `id`, `session_id`, `url`, `name`, `duration_sec`, `created_at`.
   - UI: botón “Cargar MP3” en Soundboard; lista de audios con botón Play/Stop.
   - Reproducción: `new Audio(url)` + `AudioContext` para mezclar con el mic si se desea (o canal separado).

8. **Logo del programa**
   - Reutilizar `WallpaperUploader` o crear `LogoUploader`.
   - Subir a R2: `logos/${sessionId}/logo.png`.
   - Sincronizar `studioLogoUrl` vía HostStateBroadcaster.
   - Overlay: imagen centrada/ esquina con opacidad configurable.

9. **Imágenes de fondo**
   - `WallpaperUploader` ya existe. Asegurar que se use en modo radio y que el estado se sincronice.

---

### Fase 4: Spotify y música externa (1–2 sprints)

10. **Limitaciones de Spotify**
    - La Web API de Spotify no permite streaming de audio en navegador para terceros.
    - Opciones viables:
      - **A) Screen/tab share**: El host comparte la pestaña de Spotify; el audio se captura junto con la sala. Simple pero depende de la captura del host.
      - **B) Spotify Embed**: Widget embebido para que el host controle la reproducción; los viewers no reciben el audio vía tu app (cada uno reproduce en su cliente).
      - **C) YouTube Music**: Misma lógica que YouTube; pegar link y usar el player existente.

11. **Recomendación**
    - Priorizar **YouTube Music** como fuente de música (misma integración que YouTube).
    - Para Spotify: ofrecer “Compartir pantalla con Spotify” y documentar que el host debe compartir la pestaña/ventana de Spotify.

---

### Fase 5: Claridad de micrófonos (0.5 sprint)

12. **Host**
    - EQ ya aplicado vía `AudioTrackReplacer`.
    - Añadir compresión en `AudioEqualizer` (ver punto 2).
    - Verificar `audioCaptureDefaults` (echoCancellation, noiseSuppression, autoGainControl).

13. **Espectadores que hablan (voice/co-host)**
    - LiveKit publica su audio; aplicar el mismo pipeline de EQ si se aprueba como speaker.
    - Asegurar que `DeviceSelector` y `switchActiveDevice` funcionen para invitados.
    - Nivel de ganancia: slider global “Volumen invitados” que escale el track remoto antes de mezclarlo (si aplica).

---

## 4. Modelo de datos sugerido

### Tablas nuevas

```sql
-- Audios del soundboard
CREATE TABLE live_soundboard_audios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES live_sessions(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  name TEXT NOT NULL,
  duration_sec INT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Índice para listar por sesión
CREATE INDEX idx_soundboard_session ON live_soundboard_audios(session_id);
```

### Extensiones a live_sessions (opcional)

```sql
ALTER TABLE live_sessions
  ADD COLUMN IF NOT EXISTS studio_logo_url TEXT,
  ADD COLUMN IF NOT EXISTS event_type TEXT;  -- Ya existe; usar 'radio' como valor
```

---

## 5. Componentes a crear/modificar

| Componente | Acción |
|------------|--------|
| `RadioStudioToolbar` | Nuevo toolbar específico para `event_type === 'radio'` |
| `SoundboardWithUpload` | Extender soundboard actual con upload MP3 + lista reproducible |
| `LogoUploader` | Nuevo o variante de WallpaperUploader para logo |
| `FloatingYouTubePlayer` | Añadir resize handles, persistir tamaño/posición, sync |
| `AudioEqualizer` | Añadir DynamicsCompressorNode, presets “Radio” |
| `HostStateBroadcaster` | Extender payload con `studioLogoUrl`, `soundboardAudios`, `ytFloatSize`, etc. |
| `HostStateReceiver` | Aplicar nuevo estado en viewers |

---

## 6. Orden de prioridad recomendado

1. **Chat estable** — Verificar Realtime + fallback.
2. **EQ + compresión** — Mejora inmediata de claridad.
3. **YouTube solo-audio + resize** — Valor visible con poco esfuerzo.
4. **Subida MP3 + logo** — Diferenciador para estudio de radio.
5. **Spotify vía screen share** — Documentar; implementación opcional.
6. **YouTube Music** — Si se requiere música integrada sin captura de pantalla.

---

## 7. Riesgos y mitigaciones

| Riesgo | Mitigación |
|--------|------------|
| ToS de YouTube al re-transmitir audio | Usar iframe oficial; no extraer stream de audio por backend |
| Spotify sin API de streaming | Usar screen share o YouTube Music |
| Latencia de sync YouTube | Sincronizar time cada 5–10 s; aceptar ~1–2 s de deriva |
| Peso del bundle por YouTube API | Cargar script bajo demanda; ya se hace con `loadYouTubeAPI()` |

---

## 8. Estimación de esfuerzo

| Fase | Esfuerzo | Dependencias |
|------|----------|--------------|
| Fase 1 (EQ, chat) | 3–5 días | Ninguna |
| Fase 2 (YouTube) | 2–3 días | Fase 1 |
| Fase 3 (Upload, logo) | 3–4 días | API upload existente |
| Fase 4 (Spotify/YT Music) | 2–5 días | Decisión de enfoque |
| Fase 5 (Claridad mics) | 1–2 días | Fase 1 |

**Total estimado: 11–19 días de desarrollo** (1–2 devs).
