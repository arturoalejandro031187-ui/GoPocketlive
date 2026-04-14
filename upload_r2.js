const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const fs = require('fs');
const path = require('path');

// Basic .env parser for node
const envPath = path.join(__dirname, '.env.local');
if (fs.existsSync(envPath)) {
    const envConfig = fs.readFileSync(envPath, 'utf8').split('\n');
    for (const line of envConfig) {
        if (line.includes('=')) {
            const [key, ...vals] = line.split('=');
            process.env[key.trim()] = vals.join('=').trim().replace(/['"]/g, '');
        }
    }
}

const R2_ACCESS_KEY_ID = process.env.R2_ACCESS_KEY_ID;
const R2_SECRET_ACCESS_KEY = process.env.R2_SECRET_ACCESS_KEY;
const R2_ENDPOINT = process.env.R2_ENDPOINT;
const R2_BUCKET_NAME = process.env.R2_BUCKET_NAME || 'gopocket-images';

if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_ENDPOINT) {
    console.error("Missing R2 credentials in .env.local");
    process.exit(1);
}

const s3Client = new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT.replace(/[\r\n]+/g, '').trim(),
    credentials: {
        accessKeyId: R2_ACCESS_KEY_ID.replace(/[\r\n]+/g, '').trim(),
        secretAccessKey: R2_SECRET_ACCESS_KEY.replace(/[\r\n]+/g, '').trim(),
    },
});

async function uploadCards() {
    const cardsDir = path.join(__dirname, 'public', 'cards');
    const files = fs.readdirSync(cardsDir).filter(f => f.endsWith('.png'));
    
    console.log(`Starting upload of ${files.length} cards to Cloudflare R2...`);
    let count = 0;
    
    for (const file of files) {
        const filePath = path.join(cardsDir, file);
        const fileContent = fs.readFileSync(filePath);
        
        const key = `cards/${file}`; // e.g. cards/diamantes_8.png
        
        const params = {
            Bucket: R2_BUCKET_NAME,
            Key: key,
            Body: fileContent,
            ContentType: 'image/png',
            CacheControl: 'public, max-age=31536000, immutable'
        };
        
        try {
            await s3Client.send(new PutObjectCommand(params));
            count++;
            if (count % 10 === 0) console.log(`Uploaded ${count}/${files.length}...`);
        } catch (error) {
            console.error(`Failed to upload ${file}:`, error);
        }
    }
    console.log(`Successfully uploaded ${count} cards to R2!`);
}

uploadCards();
