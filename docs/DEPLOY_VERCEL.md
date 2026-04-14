# Deploy a producción (Vercel) — disco C vs D

## Regla del proyecto: siempre Vercel CLI

Los despliegues a **producción** se hacen **siempre con Vercel CLI** (`npm run deploy`), no solo con integración Git → Vercel. Así subes exactamente el árbol de archivos de tu máquina y evitas desincronías.

| Objetivo        | Comando                    |
|----------------|----------------------------|
| **Producción** | `npm run deploy`           |
| **Preview**    | `npm run deploy:preview`   |

Equivalente directo: `npx vercel --prod --yes` (producción) o `npx vercel --yes` (preview), siempre desde la **carpeta canónica** del proyecto (ver abajo).

Requisito: haber ejecutado `vercel login` al menos una vez en esa máquina.

---

Si editas en **C:** pero a veces ejecutas `npm run deploy` desde una copia en **D:**, antes Vercel subía **D:** y los cambios de **C:** no se veían.

## Cómo funciona ahora

`npm run deploy` ejecuta `scripts/deploy-vercel.mjs`, que:

1. Lee **`deploy-canonical-root.txt`** (una línea: ruta absoluta del proyecto en **C:**), o
2. La variable de entorno **`GOPOCKET_LIVE_ROOT`**, o
3. Si no hay archivo y estás ya en **C:**, usa la carpeta actual.

Si estás en **D:** y **no** hay configuración, el deploy **se cancela** con un mensaje claro (para no subir la copia equivocada).

## En la copia de D:

1. Copia `deploy-canonical-root.example.txt` → `deploy-canonical-root.txt`
2. Deja una línea con tu ruta real en C:, por ejemplo:
   `C:\Users\ALEJANDRO\Documents\GOPOCKET LIVE ORIGINAL`
3. Ejecuta `npm run deploy` desde D: si quieres: **igual subirá lo de C:**.

`deploy-canonical-root.txt` está en `.gitignore` (no se sube a Git).
