# Consola de Radio Profesional (Phase P7)

Este plan detalla la implementación de una consola de mezcla de audio en tiempo real dentro del componente `AudioEqualizer`. Esto permitirá al Host actuar como un locutor de radio, controlando el balance entre su voz procesada y el sonido de su PC (música de YouTube, juegos, apps).

## User Review Required

> [!IMPORTANT]
> Para capturar el audio del PC, el navegador mostrará el diálogo estándar de "Compartir pantalla". El usuario **DEBE** marcar la casilla **"Compartir audio"** para que la consola reciba señal.

## Cambios Propuestos

### [Studio Component]

#### [MODIFY] [AudioEqualizer.tsx](file:///c:/Users/ALEJANDRO/Documents/GOPOCKET%20LIVE%20ORIGINAL/components/studio/AudioEqualizer.tsx)
- **Motor de Audio**: 
    - Añadir `desktopSourceRef` y `desktopGainRef`.
    - Los faders controlarán `micGain.gain.value` y `desktopGain.gain.value`.
    - Solo el canal del micrófono pasará por el EQ (Bajos/Medios/Agudos) para proteger la fidelidad de la música.
- **Interfaz**: 
    - Rediseño estilo "Consola de Radio" con faders verticales paralelos.
    - Botón "Capturar Audio PC" que dispara `getDisplayMedia`.
    - Feedback visual (VU Meter) de la mezcla final.

---

## Plan de Verificación

### Verificación Manual
1. Abrir la consola en modo Host.
2. Iniciar captura de escritorio con audio.
3. Reproducir música en una pestaña de YouTube.
4. Hablar por el micro y verificar que los faders bajen/suban cada fuente de forma independiente para el público.
