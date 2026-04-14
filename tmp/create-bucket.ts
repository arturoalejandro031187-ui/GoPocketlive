// Script temporal para crear el bucket 'post-images' en Supabase Storage
// Ejecutar con: npx tsx tmp/create-bucket.ts

import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config({ path: '.env.local' });

const url = (
    process.env.SUPABASE_URL_LIVE ||
    process.env.NEXT_PUBLIC_SUPABASE_URL_LIVE ||
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    ''
).trim();

const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY_LIVE ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ''
).trim();

if (!url || !key) {
    console.error('❌ Missing Supabase env vars');
    process.exit(1);
}

const sb = createClient(url, key, { auth: { persistSession: false } });

async function main() {
    console.log('🔗 Conectando a:', url);

    // Create bucket
    const { data, error } = await sb.storage.createBucket('post-images', {
        public: true,
        fileSizeLimit: 15 * 1024 * 1024, // 15MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/webp', 'image/gif'],
    });

    if (error) {
        if (error.message?.includes('already exists') || (error as any).statusCode === '409') {
            console.log('✅ Bucket "post-images" ya existe — nada que hacer.');
        } else {
            console.error('❌ Error creando bucket:', error.message);
            process.exit(1);
        }
    } else {
        console.log('✅ Bucket "post-images" creado exitosamente:', data);
    }

    // List buckets to verify
    const { data: buckets } = await sb.storage.listBuckets();
    console.log('\n📦 Buckets disponibles:', buckets?.map(b => `${b.name} (${b.public ? 'público' : 'privado'})`).join(', '));
}

main().catch(console.error);
