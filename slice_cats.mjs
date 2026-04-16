import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const INPUT_IMAGE = 'C:/Users/ALEJANDRO/.gemini/antigravity/brain/5c9487f6-8f71-4a36-b181-b561a6c58224/cat_emoji_grid_raw_1776288254542.png';
const OUTPUT_DIR = './public/emojis/cats';

if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
}

const names = [
    'cat_happy', 'cat_laughing', 'cat_sad', 'cat_crying',
    'cat_angry', 'cat_love', 'cat_cool', 'cat_sweat',
    'cat_blush', 'cat_blank', 'cat_wink', 'cat_worried',
    'cat_shock', 'cat_clown', 'cat_ghost', 'cat_party'
];

async function processGrid() {
    const metadata = await sharp(INPUT_IMAGE).metadata();
    const { width, height } = metadata;
    
    console.log(`Processing ${width}x${height} grid...`);
    
    const size = Math.floor(width / 4);
    
    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const index = row * 4 + col;
            const name = names[index];
            const inset = 2; // Inset para evitar capturar las líneas de la grilla magenta
            const left = col * size + inset;
            const top = row * size + inset;
            const extractSize = size - (inset * 2);
            
            console.log(`Slicing ${name} at [${left}, ${top}] with inset...`);
            
            const rawBuffer = await sharp(INPUT_IMAGE)
                .extract({ left, top, width: extractSize, height: extractSize })
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true });

            const { data, info } = rawBuffer;
            const pixelData = new Uint8Array(data);

            // Chroma Key: Magenta (#FF00FF)
            const targetR = 255;
            const targetG = 0;
            const targetB = 255;
            const threshold = 100; // Tolerancia para bordes anti-aliaseados

            for (let i = 0; i < pixelData.length; i += 4) {
                const r = pixelData[i];
                const g = pixelData[i + 1];
                const b = pixelData[i + 2];

                // Distancia al Magenta puro (#FF00FF)
                const distance = Math.sqrt(
                    Math.pow(r - 255, 2) +
                    Math.pow(g - 0, 2) +
                    Math.pow(b - 255, 2)
                );

                // Umbral muy agresivo: si está cerca del magenta, transparencia total
                if (distance < 140) {
                     // Si está muy cerca, 0. Si está en el borde, gradiente suave.
                     let alpha = 0;
                     if (distance > 100) {
                        alpha = Math.floor(((distance - 100) / 40) * 255);
                     }
                     pixelData[i + 3] = alpha;
                } else {
                    pixelData[i+3] = 255;
                }
            }

            await sharp(pixelData, { raw: { width: info.width, height: info.height, channels: 4 } })
                .png()
                .toFile(path.join(OUTPUT_DIR, `${name}.png`));
        }
    }
    
    console.log('✅ Cat emoji pack processed successfully!');
}

processGrid().catch(err => {
    console.error('❌ Error processing grid:', err);
    process.exit(1);
});
