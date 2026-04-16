import sharp from 'sharp';
import fs from 'fs/promises';
import path from 'path';

const EMOJI_DIR = './public/emojis/pixel/';

const NAMES = [
    'pixel_smile', 'pixel_laughing', 'pixel_sad', 'pixel_crying',
    'pixel_angry', 'pixel_love', 'pixel_cool', 'pixel_sweating',
    'pixel_blush', 'pixel_blank', 'pixel_wink', 'pixel_worried',
    'pixel_joy', 'pixel_clown', 'pixel_ghost', 'pixel_shock'
];

async function refineTransparency(name) {
    const filePath = path.join(EMOJI_DIR, `${name}.png`);
    
    // Check if file exists
    try {
        await fs.access(filePath);
    } catch {
        console.warn(`! File not found: ${filePath}`);
        return;
    }

    // 1. Get raw pixels
    const { data, info } = await sharp(filePath)
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });

    const { width, height } = info;
    const pixels = new Uint8Array(data);

    // 2. High-fidelity Chroma Key (Focus on removing magenta fringe)
    for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const a = pixels[i + 3];

        if (a === 0) continue; // Already transparent

        // Distance to pure magenta (255, 0, 255)
        const diffR = Math.abs(r - 255);
        const diffG = Math.abs(g - 0);
        const diffB = Math.abs(b - 255);
        
        // Remove magenta halos
        // If it looks "pinkish/magenta", reduce its alpha proportional to how close it is
        const magentaSimilarity = (diffR + diffG + diffB) / 3;
        
        if (magentaSimilarity < 100) {
            // Force fully transparent for very close matches
            if (magentaSimilarity < 60) {
                pixels[i + 3] = 0;
            } else {
                // Smoothly fade out the fringe
                const factor = (magentaSimilarity - 60) / 40; // 0.0 to 1.0
                pixels[i + 3] = Math.floor(a * factor);
            }
        }
    }

    // 3. Save back
    await sharp(pixels, { raw: { width, height, channels: 4 } })
        .toFile(filePath + '.tmp.png');
    
    await fs.rename(filePath + '.tmp.png', filePath);
    console.log(`✓ Refined ${name}.png`);
}

async function run() {
    console.log('--- REFINING EMOJI TRANSPARENCY ---');
    for (const name of NAMES) {
        await refineTransparency(name);
    }
    console.log('--- DONE ---');
}

run();
