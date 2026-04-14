import { NextRequest } from 'next/server';
import { supabaseAdminAuth } from '@/lib/supabase/multi-client';
import type { User } from '@supabase/supabase-js';

export async function dmGetUser(req: NextRequest): Promise<User | null> {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return null;
    const admin = supabaseAdminAuth();
    const {
        data: { user },
        error,
    } = await admin.auth.getUser(token);
    if (error || !user) return null;
    return user;
}

export function bearerFrom(req: NextRequest): string | null {
    return req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim() || null;
}
