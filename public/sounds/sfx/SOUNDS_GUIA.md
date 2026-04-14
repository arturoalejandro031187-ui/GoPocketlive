# Guía para Sonidos Profesionales del Soundboard

Esta carpeta es para los **efectos de sonido predefinidos** del estudio de radio/podcast.  
Coloca archivos MP3 con estos nombres exactos para reemplazar los sonidos por defecto:

| Archivo     | Botón UI  | Descripción recomendada                    |
|-------------|-----------|--------------------------------------------|
| `aplausos.mp3` | Aplausos  | Público aplaudiendo (3-10 seg)             |
| `risa.mp3`     | Risa      | Risa de audiencia / carcajada              |
| `redoble.mp3`  | Redoble   | Redoble de tambor (suspenso)               |
| `campana.mp3`  | Campana   | Campana o timbre clásico                   |
| `bocina.mp3`   | Bocina    | Trompeta / fanfarria                       |
| `wow.mp3`      | Wow       | Gasp de sorpresa / "mind blown"            |
| `intro.mp3`    | Intro     | Sting corto de introducción (2-5 seg)      |
| `outro.mp3`    | Outro     | Sting de cierre / despedida                |
| `ding.mp3`     | Ding      | Notificación corta / campanilla            |

---

## Dónde descargar sonidos gratuitos

### 1. **Mixkit** (recomendado, sin atribución)
- URL: https://mixkit.co/free-sound-effects/
- Licencia: Uso comercial sin atribución
- **Búsquedas en inglés:**

| Para el archivo | Busca en Mixkit        |
|-----------------|------------------------|
| aplausos        | `applause` o `clapping`|
| risa            | `laugh` o `crowd laugh`|
| redoble         | `drum roll`            |
| campana         | `bell`                 |
| bocina          | `trumpet` o `fanfare`  |
| wow             | `gasp` o `surprise`    |
| intro           | `intro` o `intro transition` |
| outro           | `outro` o `ending`     |
| ding            | `ding` o `notification`|

### 2. **Pixabay**
- URL: https://pixabay.com/sound-effects/
- Búsquedas: `applause`, `laugh`, `drum roll`, `bell`, `trumpet`, `gasp`, `intro`, `notification`

### 3. **Freesound.org**
- URL: https://freesound.org/
- Filtra por licencia **CC0** (sin atribución) o **CC-BY** (requiere crédito)
- Búsquedas: mismas palabras clave que arriba

---

## Pasos para agregar tus sonidos

1. Entra a Mixkit (o Pixabay/Freesound).
2. Busca el efecto (ej: `applause`).
3. Descarga el MP3.
4. Renómbralo exactamente como en la tabla (ej: `aplausos.mp3`).
5. Colócalo en esta carpeta: `public/sounds/sfx/`.
6. Reinicia o recarga la app si ya está en ejecución.

Los sonidos personalizados tienen prioridad sobre los del CDN. Si no existe el archivo, se usa el sonido por defecto.

---

## Si un botón no suena

Algunos sonidos del CDN pueden fallar. La solución más confiable es **agregar tus propios MP3**:

1. Entra a https://mixkit.co/free-sound-effects/
2. Busca el efecto (ej: `gasp` para Wow, `intro` para Intro)
3. Descarga el MP3
4. Renómbralo y colócalo en esta carpeta

Así tendrás control total y calidad profesional garantizada.
