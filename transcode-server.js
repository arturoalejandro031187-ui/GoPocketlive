/**
 * GoPocket Transcode Server v2 — Arquitectura async
 *
 * Flujo:
 *  1. Vercel sube el video original a R2 (inmediato, sin bloquear al usuario)
 *  2. Vercel llama POST /transcode-async con { inputUrl, outputKey } (fire-and-forget)
 *  3. Este servidor descarga el video de R2, lo convierte a H.264/AAC con FFmpeg,
 *     y lo re-sube al mismo key en R2, reemplazando el original.
 *  4. Los usuarios ven el video progresivamente mejor (HEVC→H.264 en minutos).
 */
const express = require('express');
const { execFile } = require('child_process');
const { v4: uuidv4 } = require('uuid');
const fs = require('fs');
const path = require('path');
const os = require('os');
const https = require('https');
const http = require('http');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');

const app = express();
app.use(express.json({ limit: '1mb' }));

const PORT = 3333;
const SECRET_TOKEN = 'gp_transcode_2024_xK9mNpQr7vWz';

// Credenciales R2 de Cloudflare
const R2_ENDPOINT   = 'https://9f0b79427bd07eec4c484d8322a70d2f.r2.cloudflarestorage.com';
const R2_ACCESS_KEY = '441ad9b240e130d0021e752081d41540';
const R2_SECRET_KEY = '2641c604d7d8816dbb41eb98284b9c3a34cb2eb9983ee20bbd95ddb95e3de49f';
const R2_BUCKET     = 'gopocket-images';

const TMP_DIR = path.join(os.tmpdir(), 'gopocket-transcode');
if (!fs.existsSync(TMP_DIR)) fs.mkdirSync(TMP_DIR, { recursive: true });

function getR2Client() {
    return new S3Client({
        region: 'auto',
        endpoint: R2_ENDPOINT,
        credentials: { accessKeyId: R2_ACCESS_KEY, secretAccessKey: R2_SECRET_KEY },
    });
}

function requireAuth(req, res, next) {
    if (req.headers['x-transcode-token'] !== SECRET_TOKEN) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
}

/** Descarga una URL a un archivo local */
function downloadFile(url, destPath) {
    return new Promise((resolve, reject) => {
        const proto = url.startsWith('https') ? https : http;
        const file = fs.createWriteStream(destPath);
        proto.get(url, (res) => {
            if (res.statusCode !== 200) {
                reject(new Error(`Download failed: ${res.statusCode} ${url}`));
                return;
            }
            res.pipe(file);
            file.on('finish', () => file.close(resolve));
        }).on('error', (err) => {
            fs.unlink(destPath, () => {});
            reject(err);
        });
    });
}

/** Convierte con FFmpeg a H.264/AAC */
function transcodeToH264(inputPath, outputPath) {
    return new Promise((resolve, reject) => {
        const args = [
            '-i', inputPath,
            '-c:v', 'libx264',
            '-preset', 'ultrafast',
            '-pix_fmt', 'yuv420p',
            '-crf', '23',
            '-c:a', 'aac',
            '-b:a', '128k',
            '-movflags', '+faststart',
            '-y',
            outputPath,
        ];
        execFile('ffmpeg', args, { timeout: 15 * 60 * 1000 }, (err) => {
            if (err) reject(err);
            else resolve();
        });
    });
}

/** Sube un archivo a R2 */
async function uploadToR2(filePath, key) {
    const body = fs.readFileSync(filePath);
    await getR2Client().send(new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: key,
        Body: body,
        ContentType: 'video/mp4',
        CacheControl: 'public, max-age=31536000',
    }));
}

// Health check
app.get('/health', (req, res) => {
    res.json({ status: 'ok', version: '2.1.0', server: 'gopocket-transcode' });
});

/**
 * GET /thumbnail?url=<videoUrl>&token=<token>
 * Extrae un frame JPEG del segundo 1 del video y lo devuelve como imagen.
 * Usado por el OG image route de GoPocket Live para posts de video móvil sin poster.
 */
app.get('/thumbnail', async (req, res) => {
    const { url, token } = req.query;

    if (!token || token !== SECRET_TOKEN) {
        return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!url || typeof url !== 'string' || !url.startsWith('http')) {
        return res.status(400).json({ error: 'Missing or invalid url param' });
    }

    const jobId = uuidv4().slice(0, 8);
    const tmpOut = path.join(TMP_DIR, `thumb-${jobId}.jpg`);

    try {
        console.log(`[${jobId}] THUMBNAIL request for: ${url}`);
        await new Promise((resolve, reject) => {
            const args = [
                '-ss', '00:00:01',
                '-i', url,
                '-vframes', '1',
                '-vf', 'scale=1200:630:force_original_aspect_ratio=decrease,pad=1200:630:(ow-iw)/2:(oh-ih)/2:black',
                '-q:v', '3',
                '-y',
                tmpOut,
            ];
            execFile('ffmpeg', args, { timeout: 15_000 }, (err, stdout, stderr) => {
                if (err) {
                    console.warn(`[${jobId}] thumbnail ffmpeg error:`, stderr || err.message);
                    reject(err);
                } else {
                    resolve(null);
                }
            });
        });

        if (!fs.existsSync(tmpOut) || fs.statSync(tmpOut).size < 100) {
            return res.status(500).json({ error: 'Frame extraction failed' });
        }

        const buf = fs.readFileSync(tmpOut);
        console.log(`[${jobId}] THUMBNAIL OK — ${buf.length} bytes`);
        res.set({
            'Content-Type': 'image/jpeg',
            'Content-Length': buf.length,
            'Cache-Control': 'public, max-age=3600',
        });
        return res.send(buf);

    } catch (err) {
        console.error(`[${jobId}] THUMBNAIL FAILED:`, err.message);
        return res.status(500).json({ error: 'Could not extract thumbnail', detail: err.message });
    } finally {
        try { if (fs.existsSync(tmpOut)) fs.unlinkSync(tmpOut); } catch {}
    }
});

/**
 * POST /transcode-async
 * Body: { inputUrl: string, outputKey: string }
 * Responde 202 inmediatamente; hace el trabajo en background.
 */
app.post('/transcode-async', requireAuth, (req, res) => {
    const { inputUrl, outputKey } = req.body;
    if (!inputUrl || !outputKey) {
        return res.status(400).json({ error: 'inputUrl and outputKey required' });
    }

    // Respuesta inmediata — el cliente no espera
    res.status(202).json({ status: 'queued', outputKey });

    // Trabajo en background
    const jobId = uuidv4().slice(0, 8);
    const inputPath  = path.join(TMP_DIR, `${jobId}-input`);
    const outputPath = path.join(TMP_DIR, `${jobId}-output.mp4`);

    console.log(`[${jobId}] START transcode: ${inputUrl} → ${outputKey}`);

    (async () => {
        try {
            console.log(`[${jobId}] Downloading...`);
            await downloadFile(inputUrl, inputPath);
            const inputMB = Math.round(fs.statSync(inputPath).size / 1024 / 1024);
            console.log(`[${jobId}] Downloaded ${inputMB}MB. Transcoding...`);

            await transcodeToH264(inputPath, outputPath);
            const outputMB = Math.round(fs.statSync(outputPath).size / 1024 / 1024);
            console.log(`[${jobId}] Transcoded to ${outputMB}MB. Uploading to R2...`);

            await uploadToR2(outputPath, outputKey);
            console.log(`[${jobId}] DONE — replaced ${outputKey} in R2 with H.264`);
        } catch (err) {
            console.error(`[${jobId}] FAILED:`, err.message);
        } finally {
            fs.unlink(inputPath,  () => {});
            fs.unlink(outputPath, () => {});
        }
    })();
});

app.listen(PORT, '0.0.0.0', () => {
    console.log(`GoPocket Transcode Server v2.1 running on port ${PORT}`);
});

process.on('uncaughtException', (err) => console.error('[uncaughtException]', err));
