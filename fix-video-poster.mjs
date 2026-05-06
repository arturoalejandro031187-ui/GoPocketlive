/**
 * fix-video-poster.mjs
 * 
 * Para un post de video sin poster:
 * 1. Pide thumbnail al servidor Hetzner
 * 2. Sube el JPEG a R2
 * 3. Actualiza images[] del post en Supabase con el poster como images[1]
 * 
 * Uso: node fix-video-poster.mjs <postId>
 */

import { createClient } from '@supabase/supabase-js';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';

const POST_ID = process.argv[2];
if (!POST_ID) {
    console.error('Uso: node fix-video-poster.mjs <postId>');
    process.exit(1);
}

// Config
const SUPABASE_URL  = 'https://uswmgucdgmdvpyxowjwk.supabase.co';
const SUPABASE_KEY  = 'sb_secret_VAqcIZVmznSNrvraQUUZ9Q_XiDEbe3x';
const R2_ENDPOINT   = 'https://9f0b79427bd07eec4c484d8322a70d2f.r2.cloudflarestorage.com';
const R2_ACCESS_KEY = '441ad9b240e130d0021e752081d41540';
const R2_SECRET_KEY = '2641c604d7d8816dbb41eb98284b9c3a34cb2eb9983ee20bbd95ddb95e3de49f';
const R2_BUCKET     = 'gopocket-images';
const R2_PUBLIC_URL = 'https://pub-5b2462102a09402eaad6f79f06b296c3.r2.dev';
const TRANSCODE_URL = 'http://178.156.237.229:3333';
const TRANSCODE_TOK = 'gp_transcode_2024_xK9mNpQr7vWz';

const db = createClient(SUPABASE_URL, SUPABASE_KEY);
const s3 = new S3Client({
    region: 'auto',
    endpoint: R2_ENDPOINT,
    credentials: { accessKeyId: R2_ACCESS_KEY, secretAccessKey: R2_SECRET_KEY },
});

async function main() {
    console.log(`\n🔍 Buscando post ${POST_ID}...`);
    const { data: post, error } = await db
        .from('social_posts')
        .select('id, user_id, images')
        .eq('id', POST_ID)
        .maybeSingle();

    if (error || !post) {
        console.error('❌ Post no encontrado:', error?.message);
        process.exit(1);
    }

    const images = Array.isArray(post.images) ? post.images : [];
    console.log('📋 images[] actual:', images);

    // Detectar la URL del video (primer elemento)
    const videoUrl = images[0];
    if (!videoUrl || !/\.(mp4|mov|m4v|webm|3gp)/i.test(videoUrl)) {
        console.error('❌ No se encontró un video en images[0]');
        process.exit(1);
    }

    // Verificar si ya tiene poster
    const hasPoster = images.length > 1 && images[1];
    if (hasPoster) {
        console.log('✅ El post ya tiene poster en images[1]:', images[1]);
        process.exit(0);
    }

    console.log(`\n🎬 Video detectado: ${videoUrl}`);
    console.log(`\n📸 Solicitando thumbnail a Hetzner...`);

    const thumbEndpoint = `${TRANSCODE_URL}/thumbnail?url=${encodeURIComponent(videoUrl)}&token=${encodeURIComponent(TRANSCODE_TOK)}`;
    const thumbRes = await fetch(thumbEndpoint, { signal: AbortSignal.timeout(20_000) });
    
    if (!thumbRes.ok) {
        const txt = await thumbRes.text();
        console.error('❌ Hetzner thumbnail error:', thumbRes.status, txt);
        process.exit(1);
    }

    const thumbBuf = await thumbRes.arrayBuffer();
    console.log(`✅ Thumbnail obtenido: ${(thumbBuf.byteLength / 1024).toFixed(1)} KB`);

    // Subir a R2
    const thumbKey = `social/${post.user_id}/${Date.now()}-poster.jpg`;
    console.log(`\n☁️  Subiendo poster a R2 (${thumbKey})...`);

    await s3.send(new PutObjectCommand({
        Bucket: R2_BUCKET,
        Key: thumbKey,
        Body: Buffer.from(thumbBuf),
        ContentType: 'image/jpeg',
        CacheControl: 'public, max-age=31536000',
    }));

    const posterUrl = `${R2_PUBLIC_URL}/${thumbKey}?gpVideoPoster=1`;
    console.log(`✅ Poster subido: ${posterUrl}`);

    // Actualizar post en Supabase
    const newImages = [videoUrl, posterUrl];
    console.log(`\n📝 Actualizando images[] en Supabase...`);

    const { error: updateErr } = await db
        .from('social_posts')
        .update({ images: newImages })
        .eq('id', POST_ID);

    if (updateErr) {
        console.error('❌ Error actualizando post:', updateErr.message);
        process.exit(1);
    }

    console.log(`\n✅ ¡Listo! Post actualizado con poster.`);
    console.log(`   images[0] = ${videoUrl}`);
    console.log(`   images[1] = ${posterUrl}`);
    console.log(`\n🔗 OG Image URL: https://live.gopocket.com.mx/api/og/perfil-post?post=${POST_ID}`);
    console.log(`\n⚡ Ahora ve a https://developers.facebook.com/tools/debug/?q=${encodeURIComponent('https://live.gopocket.com.mx/perfil/' + post.user_id + '/p/' + POST_ID)} para limpiar el cache de Threads/Meta`);
}

main().catch(e => { console.error('Fatal:', e); process.exit(1); });
