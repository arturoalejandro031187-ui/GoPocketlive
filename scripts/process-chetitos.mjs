import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const inputDir = 'C:/Users/ALEJANDRO/Downloads/CHETITOS EMOJI';
const outputDir = 'c:/Users/ALEJANDRO/Documents/GOPOCKET LIVE ORIGINAL/public/emojis/chetitos';

const mapping = [
    { original: 'AMOR CRUNCH.png', target: 'chetito_love.png' },
    { original: 'CRUNCH EXTREMO.png', target: 'chetito_crunch_extreme.png' },
    { original: 'ENCENDIDO.png', target: 'chetito_lit.png' },
    { original: 'ENCHILADO.png', target: 'chetito_spicy.png' },
    { original: 'ENPOLVADO.png', target: 'chetito_powdered.png' },
    { original: 'ESTRELLA PAPAS.png', target: 'chetito_star.png' },
    { original: 'FELIZ POLVO.png', target: 'chetito_happy_dust.png' },
    { original: 'FLAMING.png', target: 'chetito_flaming.png' },
    { original: 'MANOS DE POLVO.png', target: 'chetito_hands_dust.png' },
    { original: 'PAPAS BIEN.png', target: 'chetito_good.png' },
    { original: 'PAWS.png', target: 'chetito_paws.png' },
    { original: 'PAZ Y AMOR.png', target: 'chetito_peace_love.png' },
];

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

async function processImages() {
    console.log('Processing Chetitos Emojis...');
    for (const item of mapping) {
        const inputPath = path.join(inputDir, item.original);
        const outputPath = path.join(outputDir, item.target);

        if (!fs.existsSync(inputPath)) {
            console.warn(`Warning: File ${item.original} not found at ${inputPath}`);
            continue;
        }

        console.log(`Upscaling ${item.original} -> ${item.target}`);
        
        // Upscale to 1024x1024 for high quality
        // We use Lanczos3 for high quality downscaling/upscaling
        await sharp(inputPath)
            .resize(1024, 1024, {
                kernel: 'lanczos3',
                fit: 'contain',
                background: { r: 0, g: 0, b: 0, alpha: 0 }
            })
            .png({ compressionLevel: 9, quality: 100 })
            .toFile(outputPath);

        console.log(`Saved ${item.target}`);
    }
    console.log('Processing complete!');
}

processImages().catch(err => {
    console.error('Error during processing:', err);
    process.exit(1);
});
