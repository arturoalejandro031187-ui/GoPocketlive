import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const INPUT_IMAGE = 'C:/Users/ALEJANDRO/.gemini/antigravity/brain/0297a1ef-263f-459c-8df4-d3950222a6ab/true_cat_emojis_1776642653884.png';
const OUTPUT_DIR = './public/emojis/kawaii-cats';

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const names = [
    'cat_happy', 'cat_laugh', 'cat_wink', 'cat_love', 'cat_shock', 'cat_sad',
    'cat_surprise', 'cat_crying', 'cat_sleep', 'cat_shy', 'cat_kiss', 'cat_giggle',
    'cat_confused', 'cat_angry', 'cat_excited', 'cat_blush', 'cat_doubt', 'cat_smirk'
];

async function processGrid() {
    console.log(`Extracting kawaii cats pack from ${INPUT_IMAGE}...`);

    // Detectar el grid (excluyendo el texto superior, asumiendo top 120 pixels pueden ser texto o borde blanco)
    const thresholdBuffer = await sharp(INPUT_IMAGE)
        .extract({ left: 0, top: 0, width: 1024, height: 1024 })
        .grayscale()
        .threshold(240) // El borde del sticker es blanco puro
        .toBuffer();

    const { info: trimInfo } = await sharp(thresholdBuffer)
        .trim()
        .toBuffer({ resolveWithObject: true });

    console.log('Detected Emoji Grid Content Box:', trimInfo);

    const gridX = trimInfo.trimOffsetLeft;
    const gridY = trimInfo.trimOffsetTop;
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
            
            const pad = 10;
            const extractL = Math.max(0, left - pad);
            const extractT = Math.max(0, top - pad);
            const extractW = Math.min(1024 - extractL, Math.floor(cellW) + (pad * 2));
            const extractH = Math.min(1024 - extractT, Math.floor(cellH) + (pad * 2));

            const buffer = await sharp(INPUT_IMAGE)
                .extract({ left: extractL, top: extractT, width: extractW, height: extractH })
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            const { data, info } = buffer;
            const pixelData = new Uint8Array(data);

            // Background discovery (corner sampling)
            // Using the corners to pick up the exact off-white background
            const bgR = pixelData[0], bgG = pixelData[1], bgB = pixelData[2];

            for (let i = 0; i < pixelData.length; i += 4) {
                const r = pixelData[i];
                const g = pixelData[i + 1];
                const b = pixelData[i + 2];

                // If close to white or background color
                if (r > 240 && g > 240 && b > 240) {
                    pixelData[i + 3] = 0; // Transparente
                } else {
                    const distToBg = Math.sqrt(Math.pow(r - bgR, 2) + Math.pow(g - bgG, 2) + Math.pow(b - bgB, 2));
                    if (distToBg < 15) {
                        pixelData[i + 3] = 0;
                    }
                }
            }

            // Trim the extra transparent space around the cat face
            await sharp(pixelData, { raw: { width: info.width, height: info.height, channels: 4 } })
                .trim()
                .resize(64, 64, { fit: 'contain', background: { r: 0, g: 0, b:0, alpha: 0 } }) // Resize a tamaño texto
                .png()
                .toFile(path.join(OUTPUT_DIR, `${name}.png`));
        }
    }

    console.log('✅ All 18 cat emojis extracted and cleaned successfully!');
}

processGrid().catch(err => {
    console.error('❌ FATAL ERROR during extraction:', err);
    process.exit(1);
});
