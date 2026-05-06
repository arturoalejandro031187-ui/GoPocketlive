import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { dmGetUser } from '../_auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
    const user = await dmGetUser(req);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const db = supabaseAdminLive();

    const [profileRes, businessRes, channelsRes] = await Promise.all([
        db.from('profiles').select('id, full_name, nickname, avatar_url').eq('id', user.id).maybeSingle(),
        db.from('business_profiles').select('id, name, avatar_url').eq('owner_id', user.id),
        db.from('creator_channels').select('id, display_name, avatar_url').eq('owner_id', user.id)
    ]);

    const personal = profileRes.data || { id: user.id, full_name: 'Usuario', nickname: null, avatar_url: null };
    
    const businesses = (businessRes.data || []).map((b: any) => ({
        id: b.id,
        name: b.name,
        avatar_url: b.avatar_url
    }));

    const channels = (channelsRes.data || []).map((c: any) => ({
        id: c.id,
        name: c.display_name,
        avatar_url: c.avatar_url
    }));

    return NextResponse.json({
        personal: {
            id: personal.id,
            name: personal.nickname ? `@${personal.nickname.replace(/^@+/, '')}` : (personal.full_name || 'Personal'),
            avatar_url: personal.avatar_url
        },
        businesses,
        channels
    });
}
