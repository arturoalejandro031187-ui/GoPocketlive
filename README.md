### GoPocket Live — Arquitectura de Lives en Alta Calidad

**Stack base**: LiveKit self‑hosted en Hetzner + HLS ABR + R2/CDN  
**Objetivo**: que todos los eventos (ventas, cursos, podcast, conciertos, rifas, servicios, streamers, despachos, cursos) se vean como TikTok/YouTube, no como llamada de Zoom, con 50–100 lives simultáneos y 500–1000 viewers por live (principalmente México).

---

### 1. Principios de diseño

- **Broadcast, no videollamada**  
  - WebRTC (LiveKit) se usa solo para **captura e interacción** (host/co‑host).  
  - El público masivo consume **HLS ABR** (buffer 15–25s, estilo YouTube).

- **Escalabilidad y costo**  
  - Los viewers no se conectan al SFU; consumen contenido desde CDN/R2.  
  - El SFU escala por número de hosts, no por número de viewers.

- **Calidad percibida**  
  - Se garantiza al menos un perfil **720p HD** para la mayoría de devices.  
  - Se ofrecen 1080p (30 o 60 fps) cuando red/dispositivo lo permiten.

---

### 2. Topología de servidores

- **Nodo(s) SFU LiveKit**  
  - Función: manejar salas WebRTC (host + co‑hosts).  
  - Requisitos iniciales:  
    - 1× CPX41 (o similar): 8–16 GB RAM, buen ancho de banda.  
    - Con crecimiento: 2–3 nodos SFU detrás de load balancer (sticky por room).

- **Nodo(s) Egress/Transcoder**  
  - Función: convertir la sala LiveKit → **HLS ABR (multi‑calidad)**.  
  - Puede ser 1 nodo CPU potente, y crecer en pool según número de lives “grandes”.  

- **Nodo TURN (coturn)**  
  - Función: garantizar conectividad WebRTC en móviles / NAT estrictos.  
  - Puede iniciar en el mismo nodo SFU y separarse cuando el tráfico crezca.

---

### 3. Flujos principales

#### 3.1 Flujo Host / Cohost (WebRTC)

1. Host entra a la sala LiveKit desde navegador o app.  
2. LiveKit publica video/audio con perfiles de calidad definidos:  
   - Eventos normales (ventas/cursos/servicios/rifas):  
     - 1080p30 @ ~5.5 Mbps, keyframe 2s, H.264 High.  
   - Conciertos / gaming:  
     - 1080p60 @ ~9 Mbps, keyframe 2s.  
3. `simulcast`, `dynacast` y `adaptiveStream` están **activos** en cliente y servidor.  
4. Uno o pocos co‑hosts pueden entrar con su cámara/micrófono (entrevistas, invitados).

#### 3.2 Flujo Público (HLS ABR)

1. Cuando la sesión pasa a `status = 'live'` y viewers ≥ umbral (ej. 30), el backend llama a `EgressClient.startRoomCompositeEgress`.  
2. Egress genera un **ladder ABR** de 3 perfiles, por ejemplo:

   **Perfil “normal” (ventas/cursos/podcast):**

   - 1080p30 – 5.5 Mbps  
   - 720p30 – 3.0 Mbps  
   - 480p30 – 1.3 Mbps  

   **Perfil “concierto/gaming”:**

   - 1080p60 – 8.5–10 Mbps  
   - 720p60 – 5.0–6.0 Mbps  
   - 480p30 – 1.5 Mbps  

3. Los segmentos HLS se escriben en R2 (`live_hls/{session_id}/live.m3u8`) y se sirven por CDN.  
4. Todos los viewers no interactivos consumen la URL HLS a través de `HLSPlayer` (con ABR automático).

---

### 4. Configuración de LiveKit (nivel servidor)

#### 4.1 Codecs y simulcast

```yaml
rtc:
  allowed_codecs:
    - mime: video/h264
    - mime: audio/opus
  enabled_codecs:
    - mime: video/h264
      simulcast: true
```

- Solo H.264 para máxima compatibilidad móvil.  
- Simulcast activado para permitir múltiples capas desde el host.

#### 4.2 Límites de bitrate

```yaml
limits:
  max_incoming_bitrate: 10000000    # 10 Mbps por publisher (conciertos)
  max_outgoing_bitrate: 15000000
```

- Protege el SFU de publishers mal configurados.  
- Para eventos normales se puede bajar `max_incoming_bitrate` a ~6 Mbps.

#### 4.3 Gestión de salas

```yaml
room:
  empty_timeout: 300   # cierra sala vacía en 5 min
  playout_delay: 0     # WebRTC en tiempo real
```

---

### 5. TURN (coturn) para México

#### 5.1 Configuración básica de coturn

`/etc/turnserver.conf` (resumen):

```bash
realm=tu-dominio.com
lt-cred-mech
user=livekitturn:CLAVE_SUPER_SECRETA
listening-port=3478
tls-listening-port=5349
fingerprint
no-stdout-log
```

#### 5.2 Integración con LiveKit

```yaml
turn:
  enabled: true
  servers:
    - uri: "turns:tu-dominio.com:5349"
      username: "livekitturn"
      credential: "CLAVE_SUPER_SECRETA"
```

- Abrir puertos 3478/5349 UDP/TCP y rango RTP (ej. 50000–60000 UDP).  
- Esto reduce “no conecta / se ve mal” en redes móviles y corporativas mexicanas.

---

### 6. Egress HLS ABR

#### 6.1 Política de encendido/apagado

- **Encender** egress cuando:
  - `live_sessions.status = 'live'`  
  - `viewer_count >= 30` (o el umbral que defina el negocio).

- **Apagar** egress cuando:
  - `status` pase a `ended`, o  
  - `viewer_count = 0` durante X minutos.

#### 6.2 Parámetros recomendados

- `segmentDuration`: 3 s  
- `playlistName`: `index.m3u8`  
- `livePlaylistName`: `live.m3u8`  
- Video: H.264 High, keyframe 2 s.  
- Audio: OPUS 48kHz, 160–192 kbps.

---

### 7. Comportamiento del cliente GoPocket Live

#### 7.1 LiveKitRoom (host)

- `adaptiveStream: true`  
- `dynacast: true`  
- `publishDefaults.simulcast: true`  
- `videoEncoding.maxBitrate` y `maxFramerate` según tipo de evento:  
  - Normal (ventas/cursos/servicios): 1080p30 ~5.5 Mbps.  
  - Concierto/gaming: 1080p60 ~9 Mbps.
- `videoCaptureDefaults` alineado (1080p30 o 1080p60).

#### 7.2 Selección de modo para el viewer

- Si existe `egress_hls_url` y `status = 'live'`:
  - **Viewer**: usar siempre `HLSPlayer` con esa URL.  
  - **Host/co‑host**: seguir dentro de `LiveKitRoom` (en tiempo real).

- Si no existe egress (pocos viewers / backstage):
  - Viewer puede ver WebRTC directo o un modo “sala pequeña”.

---

### 8. Operación y escalado

- **Monitorear**:
  - CPU de nodos Egress (transcoding).  
  - Ancho de banda de nodos SFU.  
  - Errores de TURN y porcentaje de conexiones que lo usan.

- **Escalar**:
  - Añadir nodos Egress si se saturan al transcoding (especialmente en conciertos 1080p60).  
  - Añadir nodos SFU cuando hosts concurrentes aumenten.

---

### 9. Deploy a producción (Vercel)

**Siempre por Vercel CLI** — no depender solo del push a Git para publicar.

```bash
npm run deploy          # producción (equivale a npx vercel --prod --yes)
npm run deploy:preview  # preview
```

Requisitos: `vercel login` al menos una vez en la máquina. Detalle de carpeta canónica (C: vs D:): ver `docs/DEPLOY_VERCEL.md`.

---

Con esta arquitectura, GoPocket Live entrega video **HD estilo TikTok/YouTube** en todos los dispositivos usando LiveKit self‑hosted en Hetzner, HLS ABR y buenas prácticas de red y configuración.

