import sharp from 'sharp';
import fs from 'fs';
import path from 'path';

const inputImagePath = 'C:/Users/ALEJANDRO/.gemini/antigravity/brain/5c9487f6-8f71-4a36-b181-b561a6c58224/pixel_emoji_grid_full_1776284633323.png';
const outputDir = 'c:/Users/ALEJANDRO/Documents/GOPOCKET LIVE ORIGINAL/public/emojis/pixel';

if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

async function slice() {
    console.log('Slicing image and removing magenta background (#FF00FF)...');
    
    // Create a version of the full image with transparency
    // We'll use the 'chromakey-like' approach by selecting the magenta color
    // Sharp doesn't have a direct "replace color with alpha" for a specific hex easily without bit manipulation or using a mask.
    // However, we can use the 'transparent-from-color' logic or just re-process each slice.
    
    const metadata = await sharp(inputImagePath).metadata();
    const width = metadata.width;
    const height = metadata.height;
    
    const cellWidth = Math.floor(width / 4);
    const cellHeight = Math.floor(height / 4);

    const emojiNames = [
        'smile', 'laughing', 'sad', 'crying',
        'angry', 'love', 'cool', 'sweating',
        'blush', 'blank', 'wink', 'worried',
        'joy', 'clown', 'ghost', 'shock'
    ];

    for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 4; col++) {
            const index = row * 4 + col;
            const name = emojiNames[index];
            const left = col * cellWidth;
            const top = row * cellHeight;

            // Strategy: Extract -> Apply transparency based on magenta -> Save
            // Since pixel art is sharp, we can use a simple threshold or exact match
            // Note: Sharp lets us join an alpha channel. 
            // We'll use a trick: get the channels, find where R=255, G=0, B=255, and set A=0.
            
            await sharp(inputImagePath)
                .extract({ left, top, width: cellWidth, height: cellHeight })
                .ensureAlpha()
                .raw()
                .toBuffer({ resolveWithObject: true })
                .then(({ data, info }) => {
                    for (let i = 0; i < data.length; i += 4) {
                        const r = data[i];
                        const g = data[i + 1];
                        const b = data[i + 2];
                        
                        // Magenta check (allowing for slight variations if any)
                        if (r > 240 && g < 15 && b > 240) {
                            data[i + 3] = 0; // Set Alpha to 0
                        }
                    }
                    return sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } })
                        .png()
                        .toFile(path.join(outputDir, `pixel_${name}.png`));
                });
            
            console.log(`Saved transparent pixel_${name}.png`);
        }
    }
    console.log('Finished slicing with transparency!');
}

slice().catch(err => {
    console.error('Error slicing:', err);
    process.exit(1);
});
