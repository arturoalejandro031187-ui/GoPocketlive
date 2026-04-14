### Guía de Optimización para Android e iOS

Este documento resume **qué mejorar** en la experiencia móvil (Android e iOS) de GoPocket Live:

- Calidad de video y HLS.
- WebRTC/LiveKit en móviles.
- Pizarra/whiteboard y slides.
- UX general (pantalla completa, zoom, teclado).

No es código, es un mapa de cambios recomendados.

---

### 1. Calidad de video y HLS (Android + iOS)

#### 1.1. Caching de segmentos HLS

Archivo relevante: `app/api/video-proxy/route.ts`

Problema:

- Para segmentos de live (`.ts` o similares), hoy se usa:
  - `Cache-Control: public, max-age=3600, s-maxage=3600...`
- En directos, esto puede causar:
  - Pantalla congelada (segmentos “viejos”) en Safari iOS.
  - Saltos raros en Android con redes móviles.

Recomendación:

- Distinguir **manifiestos** (`.m3u8`) de **segmentos**.
- Para **manifiestos de live**:
  - `Cache-Control: no-cache, no-store, must-revalidate`
- Para **segmentos de live**:
  - Cache corto o incluso `no-store` (según CDN).

Si el CDN (R2/Cloudflare) ya sirve los segmentos con buena política, limitar el uso del `video-proxy` solo a donde sea realmente necesario (CORS u ofuscación).

#### 1.2. ABR inicial demasiado agresivo

Archivo relevante: `components/HLSPlayer.tsx`

Configuración actual de `Hls`:

- `abrEwmaDefaultEstimate: 12000000` (12 Mbps).
- `abrBandWidthFactor: 0.99`.

En Android/iOS esto empuja al reproductor a usar la capa 1080p demasiado pronto:

- En 4G/5G real provoca rebuffer frecuente.

Recomendación:

- Bajar `abrEwmaDefaultEstimate` a un rango más conservador:
  - Ejemplo: 3–6 Mbps (`3_000_000` a `6_000_000`).
- Mantener la lógica de ABR, pero dejar que suba gradualmente según throughput real.

Resultado:

- Menos congelamientos en móviles.
- Mejor experiencia percibida en redes normales.

---

### 2. WebRTC/LiveKit en móviles

#### 2.1. Perfiles de publicación por tipo de dispositivo

Archivo relevante: `app/live/[id]/page.tsx` (`roomOptions`)

Estado actual:

- Perfiles correctos por tipo de evento:
  - Normal: 1080p30 @ 5.5 Mbps.
  - Concierto/gaming: 1080p60 @ 9 Mbps.
- Pero, en dispositivos móviles, muchas cámaras/webviews no manejan bien 1080p60.

Recomendación:

- Detectar **si el dispositivo es móvil** (user-agent / `navigator.userAgent` o feature detection).
- En móviles:
  - Para eventos normales:
    - Captura: **720p30**.
  - Para conciertos/gaming:
    - Captura: **720p60** (o 1080p30) según pruebas.
- Mantener 1080p60 para **desktop/OBS**.

Beneficio:

- Menos fallos de cámara, menos sobrecarga de CPU en móviles.
- Calidad estable sin micro-cortes.

#### 2.2. TURN obligatorio para México móvil

Configuración fuera del repo (server LiveKit + coturn).

Problema:

- Sin TURN bien configurado, móviles en Telcel/AT&T/redes corporativas sufren:
  - Errores de conexión.
  - Baja calidad extrema en WebRTC.

Recomendación:

- Desplegar `coturn` cercano a México e integrarlo en `server.yaml` de LiveKit:
  - `turn.enabled: true`.
  - `turn.servers` con `uri`, `username`, `credential`.
- Abrir puertos 3478/5349 UDP/TCP y rango RTP UDP.

Beneficio:

- Conexiones más estables para host/co-host en Android/iOS.

---

### 3. Problemas de “zoom” y recorte en iOS/Android

#### 3.1. Normalizar el viewport móvil

Meta:

- Evitar que `100vh` cause recortes cuando:
  - Aparece/desaparece barra de URL.
  - Aparece teclado.
  - Cambia orientación.

Recomendación:

- Usar `100dvh` donde sea posible (Chrome + Safari modernos).
- Fallback con variable `--app-height`:
  - En JS:
    - En `resize`, `orientationchange` y `visualViewport.resize`:
      - `document.documentElement.style.setProperty('--app-height', window.innerHeight + 'px');`
  - En CSS:
    - Contenedor principal de live/pizarra:
      - `height: var(--app-height);`

#### 3.2. Redimensionar pizarra/canvas siempre que cambie el viewport

Componentes relevantes:

- Whiteboard / pizarra (panel de anotaciones).
- `AnnotationOverlay` (canvas).

Problema:

- En iOS/Android, cuando cambia el tamaño del contenedor (teclado, orientación, paneles), el canvas mantiene tamaño anterior.
- Resultado: solo se ve o se dibuja en una parte de la pizarra (ej. “1/3”).

Recomendación (patrón general):

- Cuando:
  - `showWhiteboard` pase a `true`.
  - Cambie orientación.
  - Se abra/cierre un panel lateral.
  - Se detecte `visualViewport.resize`.
- Ejecutar un **resync de canvas**:
  - Hacer doble `requestAnimationFrame` para asegurar que el layout esté estable.
  - Calcular `rect = container.getBoundingClientRect()`.
  - Ajustar:
    - `canvas.width = rect.width * devicePixelRatio`.
    - `canvas.height = rect.height * devicePixelRatio`.
    - `canvas.style.width = rect.width + 'px'`.
    - `canvas.style.height = rect.height + 'px'`.
  - En Fabric.js (si se usa):
    - `fabricCanvas.setWidth(rect.width)`.
    - `fabricCanvas.setHeight(rect.height)`.
    - `fabricCanvas.calcOffset()`.
    - `fabricCanvas.requestRenderAll()`.

Beneficio:

- La pizarra siempre ocupa toda el área prevista en móvil.
- Se eliminan casos donde solo se ve una fracción del contenido.

#### 3.3. `object-fit` para video y screen share

Comportamiento deseado:

- En modo cursos/pizarra, **no** recortar contenido.

Recomendación:

- Para `<video>` y `VideoTrack` en modo “clase/pizarra”:
  - `object-fit: contain;`
- Mantener `cover` solo si se busca efecto tipo TikTok (con recorte a propósito).

Resultado:

- Aunque la pantalla sea muy vertical, el video/screen share se verá completo (con barras negras si es necesario).

---

### 4. Teclado y overlays en Android/iOS

Problema:

- Al abrir teclado:
  - El viewport se reduce.
  - El contenedor de live/pizarra a veces no se ajusta.

Recomendación:

- Usar `visualViewport.resize` para detectar cambios de altura por teclado.
- En cada cambio:
  - Recalcular `--app-height`.
  - Forzar resync de canvas/pizarra (como en el punto 3.2).

Beneficio:

- El teclado no rompe el layout de la pizarra ni recorta el video.

---

### 5. UX y cámara en móviles

#### 5.1. Cambio entre cámara frontal y trasera

Problema:

- Actualmente el `facingMode` está fijado a `'user'` (selfie).
- Para ventas, cursos con producto físico, etc., es crítico usar la **cámara trasera**.

Recomendación:

- Añadir un toggle claro en la UI móvil:
  - “Selfie” / “Producto”.
- Para la cámara trasera:
  - Usar `facingMode: 'environment'` en constraints de captura (solo para móviles).

Beneficio:

- Mejor calidad de imagen del producto.
- Comportamiento más natural para creadores en Android/iOS.

#### 5.2. Audio unlock en iOS (mejor experiencia)

Estado:

- Ya existe `AudioUnlockOverlay`, que soluciona autoplay en la mayoría de casos.

Mejoras posibles:

- Escuchar `visibilitychange` / `pagehide`:
  - Pausar audio/HLS cuando la app se va a segundo plano.
  - Al volver, reintentar `play()` y, si falla, volver a mostrar `AudioUnlockOverlay`.

Beneficio:

- Menos casos de “video se ve pero no suena” al volver desde otra app.

---

### 6. Resumen ejecutivo

Para mejorar la experiencia en Android/iOS sin romper tu arquitectura actual:

1. **HLS**:
   - Ajustar caché de segmentos (`Cache-Control`) para directos.
   - Hacer el ABR inicial menos agresivo (3–6 Mbps en vez de 12 Mbps).

2. **WebRTC/LiveKit**:
   - Perfiles de captura específicos para móviles (720p en lugar de 1080p60).
   - TURN bien configurado y monitoreado.

3. **Layout móvil (video y pizarra)**:
   - Usar `100dvh` + `--app-height` como alto real.
   - Recalcular canvas/pizarra en cada cambio de viewport (orientación, teclado, paneles).
   - `object-fit: contain` para modos de curso/pizarra.

4. **UX móvil**:
   - Toggle frontal/trasera para creadores.
   - Manejo robusto de audio autoplay / retorno desde segundo plano.

Implementando estos puntos, la experiencia de GoPocket Live en Android e iOS se vuelve consistente: video en alta calidad aprovechando tu HLS ABR, pizarra siempre visible por completo, y WebRTC estable para quienes hablan o presentan desde móvil.

