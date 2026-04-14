import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const inputDir = 'public/regalos-gopocketlive';
const outputDir = 'public/regalos-gopocketlive';

async function makeTransparent(filename) {
    const inputPath = path.join(inputDir, filename);
    const outputPath = path.join(outputDir, filename.replace('.jpg', '.png'));

    try {
        await sharp(inputPath)
            .ensureAlpha()
            .toFormat('png')
            .raw()
            .toBuffer({ resolveWithObject: true })
            .then(({ data, info }) => {
                const { width, height, channels } = info;
                for (let i = 0; i < data.length; i += channels) {
                    const r = data[i];
                    const g = data[i + 1];
                    const b = data[i + 2];
                    
                    // Cálculo de brillo promedio
                    const brightness = (r + g + b) / 3;
                    
                    // Umbral suave (Feathering)
                    const threshold = 8;     // Totalmente transparente abajo de esto
                    const transition = 20;   // Rampa de transparencia de 20 niveles
                    
                    if (brightness < threshold) {
                        data[i + 3] = 0;
                    } else if (brightness < threshold + transition) {
                        // Cálculo gradual del alfa
                        data[i + 3] = Math.floor(((brightness - threshold) / transition) * 255);
                    } else {
                        data[i + 3] = 255;
                    }
                }
                return sharp(data, { raw: { width, height, channels } })
                    .png()
                    .toFile(outputPath);
            });
        
        console.log(`✅ Procesado: ${filename} -> .png`);
    } catch (error) {
        console.error(`❌ Error en ${filename}:`, error.message);
    }
}

const files = [
    'estrella-astral.jpg',
    'corona-aura.jpg',
    'semental-nebulosa.jpg',
    'lampara-emojis.jpg',
    'cactus-fiesta.jpg',
    'microfono-musical.jpg',
    'caldero-hype-infinito.jpg',
    'vision-cosmica.jpg',
    'huevo-dragon-luminoso.jpg',
    'te-boba-centellante.jpg',
    'lanzamiento-estelar.jpg',
    'corazon-alas-luz.jpg',
    'piedra-astral.jpg'
];

async function run() {
    console.log('🚀 Iniciando conversión a PNG transparente...');
    for (const file of files) {
        await makeTransparent(file);
    }
    console.log('✨ ¡Conversión terminada!');
}

run();
