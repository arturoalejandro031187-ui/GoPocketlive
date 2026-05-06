import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
    try {
        const { uid } = await dmGetUser(req);
        if (!uid) {
            return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
        }

        const body = await req.json();
        const { token, platform } = body;

        if (!token || !platform) {
            return NextResponse.json({ error: 'Missing token or platform' }, { status: 400 });
        }

        const db = supabaseAdminLive();
        
        // Use Admin so we bypass any RLS on push_tokens table
        const { error } = await db.from('push_tokens').upsert({
            user_id: uid,
            token,
            platform,
            updated_at: new Date().toISOString(),
        }, { onConflict: 'user_id,platform' });

        if (error) {
            console.error('[push-token API] Error saving token:', error);
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ success: true });
    } catch (err: any) {
        return NextResponse.json({ error: err.message }, { status: 500 });
    }
}
