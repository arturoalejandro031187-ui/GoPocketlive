import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabaseAdmin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL || '',
    process.env.SUPABASE_SERVICE_ROLE_KEY || '',
);

/**
 * GET /api/live/pdf-proxy?path=live-slides/xxx/reader_yyy.pdf
 * Descarga el PDF del bucket privado usando service role y lo sirve al viewer.
 * Esto evita el error 403 cuando el bucket live-resources no es público.
 */
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    try {
        const path = req.nextUrl.searchParams.get('path');
        if (!path) {
            return new NextResponse('Missing path', { status: 400 });
        }

        // Validate path — only allow live-slides/ prefix to prevent traversal
        if (!path.startsWith('live-slides/')) {
            return new NextResponse('Invalid path', { status: 403 });
        }

        // Download from Supabase storage with service role (bypasses RLS)
        const { data, error } = await supabaseAdmin.storage
            .from('live-resources')
            .download(path);

        if (error || !data) {
            console.error('[pdf-proxy] Storage error:', error);
            return new NextResponse(error?.message || 'Not found', { status: 404 });
        }

        const buffer = await data.arrayBuffer();

        return new NextResponse(buffer, {
            status: 200,
            headers: {
                'Content-Type': 'application/pdf',
                'Access-Control-Allow-Origin': '*',
                'Cache-Control': 'private, max-age=3600',
            },
        });
    } catch (err: any) {
        console.error('[pdf-proxy] Error:', err);
        return new NextResponse(err.message || 'Error', { status: 500 });
    }
}
