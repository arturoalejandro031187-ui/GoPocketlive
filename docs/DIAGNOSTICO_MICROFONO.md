# Diagnóstico: Micrófono PC y Externo no funcionan

## Causas raíz identificadas

### 1. **AudioContext suspendido en AudioEqualizer** (CRÍTICO)
- El `AudioEqualizer` crea un `AudioContext` para el procesamiento de voz.
- Los navegadores mantienen el `AudioContext` en estado `suspended` hasta que haya interacción del usuario.
- Cuando está suspendido, el stream de salida del `MediaStreamDestination` es **silencio**.
- Ese stream se usa en `AudioTrackReplacer` para reemplazar el micrófono publicado.
- **Resultado:** se publica silencio en lugar del audio real.

### 2. **Falta de `audioCaptureDefaults` en roomOptions**
- `roomOptions` solo define `videoCaptureDefaults`, no `audioCaptureDefaults`.
- LiveKit usa restricciones por defecto para el audio, que pueden fallar en algunos entornos (dispositivos múltiples, mic externo por defecto).
- No se fuerza `echoCancellation`, `noiseSuppression` ni preferencias de dispositivo.

### 3. **Orden de activación del EQ**
- Al abrir la pestaña "Estudio" del Podcast/Masterclass, el `AudioEqualizer` monta y recibe `localAudioStream`.
- Inmediatamente crea el pipeline y llama `onProcessedStream`.
- `AudioTrackReplacer` reemplaza el track publicado por el stream procesado (silencio si el contexto está suspendido).

### 4. **DeviceSelector y `switchActiveDevice`**
- `DeviceSelector` usa `room.switchActiveDevice('audioinput', deviceId)` correctamente.
- Si el EQ está publicando silencio, cambiar de micrófono no arregla el problema porque el track publicado ya es el procesado (silencio).

---

## Flujo del audio

```
[Mic físico] → LiveKit (getUserMedia) → [Track raw]
                    ↓
            LocalAudioExtractor (obtiene track)
                    ↓
            AudioEqualizer (Bass/Mid/Treble) → [Stream procesado]
                    ↓                         (SILENCIO si AudioContext suspended)
            AudioTrackReplacer (reemplaza track publicado)
                    ↓
            [Lo que escuchan los espectadores]
```

---

## Correcciones aplicadas

1. **AudioEqualizer:** Resumir `AudioContext` al montar (y en interacción si sigue suspendido).
2. **roomOptions:** Añadir `audioCaptureDefaults` con `echoCancellation`, `noiseSuppression`.
3. **Opción de bypass:** Si el EQ falla o el contexto no resume, no reemplazar (mantener mic raw).
