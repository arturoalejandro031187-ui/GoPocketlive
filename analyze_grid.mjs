import sharp from 'sharp';

const INPUT_IMAGE = 'C:/Users/ALEJANDRO/.gemini/antigravity/brain/5c9487f6-8f71-4a36-b181-b561a6c58224/kawaii_emoji_grid_full_v2_1776292717384.png';

async function analyze() {
    const { data, info } = await sharp(INPUT_IMAGE)
        .raw()
        .toBuffer({ resolveWithObject: true });

    const width = info.width;
    const height = info.height;
    
    // Escaner de filas
    // Buscamos centros de masa de píxeles amarillos o blancos en una cuadrícula.
    const centers = [];
    
    for (let y = 150; y < height; y += 10) {
        for (let x = 0; x < width; x += 10) {
            const idx = (y * width + x) * 3;
            const r = data[idx];
            const g = data[idx+1];
            const b = data[idx+2];
            
            // Si es amarillo saturado (cabeza) o el borde blanco (255)
            if ((r > 200 && g > 200 && b < 150) || (r > 250 && g > 250 && b > 250)) {
                centers.push({x, y});
            }
        }
    }
    
    // Agrupar puntos cercanos para encontrar los 18 emojis
    // ... simplificado: solo mostrar algunos puntos para depurar
    console.log(`Found ${centers.length} potential emoji pixels.`);
    if (centers.length > 0) {
        console.log(`Region example: x=${centers[0].x}, y=${centers[0].y}`);
        console.log(`End region example: x=${centers[centers.length-1].x}, y=${centers[centers.length-1].y}`);
    }
}

analyze();
