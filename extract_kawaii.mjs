import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const INPUT_IMAGE = 'C:/Users/ALEJANDRO/.gemini/antigravity/brain/5c9487f6-8f71-4a36-b181-b561a6c58224/kawaii_emoji_grid_v3_spread_1776293362700.png';
const OUTPUT_DIR = './public/emojis/kawaii-yellow';

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const names = [
    'kawaii_happy', 'kawaii_laugh', 'kawaii_wink_tongue', 'kawaii_love', 'kawaii_shock', 'kawaii_sad',
    'kawaii_surprise', 'kawaii_crying', 'kawaii_sleep', 'kawaii_shy', 'kawaii_kiss', 'kawaii_giggle',
    'kawaii_confused', 'kawaii_wink_tongue_alt', 'kawaii_excited', 'kawaii_blush', 'kawaii_doubt', 'kawaii_hidden_giggle'
];

async function processGrid() {
    console.log(`Extracting redesigned pack from ${INPUT_IMAGE}...`);

    // 1. Detectar el grid (excluyendo el texto superior)
    // Extraemos la parte inferior donde están los stickers
    const thresholdBuffer = await sharp(INPUT_IMAGE)
        .extract({ left: 0, top: 160, width: 1024, height: 864 })
        .grayscale()
        .threshold(240) // El borde del sticker es blanco puro
        .toBuffer();

    const { info: trimInfo } = await sharp(thresholdBuffer)
        .trim()
        .toBuffer({ resolveWithObject: true });

    console.log('Detected Emoji Grid Content Box:', trimInfo);

    const gridX = trimInfo.trimOffsetLeft;
    const gridY = 160 + trimInfo.trimOffsetTop;
    const gridW = trimInfo.width;
    const gridH = trimInfo.height;

    const cellW = gridW / 6;
    const cellH = gridH / 3;

    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 6; col++) {
            const index = row * 6 + col;
            if (index >= names.length) break;

            const name = names[index];
            const left = Math.floor(gridX + col * cellW);
            const top = Math.floor(gridY + row * cellH);
            
            // Margen generoso para capturar sombras y bordes completos
            const pad = 20;
            const extractL = Math.max(0, left - pad);
            const extractT = Math.max(0, top - pad);
            const extractW = Math.min(1024 - extractL, Math.floor(cellW) + (pad * 2));
            const extractH = Math.min(1024 - extractT, Math.floor(cellH) + (pad * 2));

            console.log(`- Slicing ${name} at [${extractL}, ${extractT}]`);

            const buffer = await sharp(INPUT_IMAGE)
                .extract({ left: extractL, top: extractT, width: extractW, height: extractH })
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            const { data, info } = buffer;
            const pixelData = new Uint8Array(data);

            // Background discovery (corner sampling)
            const bgR = pixelData[0], bgG = pixelData[1], bgB = pixelData[2];

            for (let i = 0; i < pixelData.length; i += 4) {
                const r = pixelData[i];
                const g = pixelData[i + 1];
                const b = pixelData[i + 2];

                const distToBg = Math.sqrt(Math.pow(r - bgR, 2) + Math.pow(g - bgG, 2) + Math.pow(b - bgB, 2));
                const isBorderOrFace = (r > 200 && g > 180); // Blanco o Amarillo

                // Si se parece al fondo y NO es claramente parte del diseño central
                if (distToBg < 60 && !isBorderOrFace) {
                    pixelData[i + 3] = 0;
                } else if (r > 240 && g > 240 && b > 240) {
                    // Refuerzo de borde blanco puro
                    pixelData[i + 3] = 255;
                }
            }

            await sharp(pixelData, { raw: { width: info.width, height: info.height, channels: 4 } })
                .trim() // Escala final para que el sticker ocupe todo el PNG
                .png()
                .toFile(path.join(OUTPUT_DIR, `${name}.png`));
        }
    }

    console.log('✅ All 18 stickers extracted and cleaned successfully!');
}

processGrid().catch(err => {
    console.error('❌ FATAL ERROR during extraction:', err);
    process.exit(1);
});
