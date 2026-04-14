import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

export async function GET() {
    try {
        const admin = supabaseLiveDataAdmin();
        // Query postgres information_schema via RPC or directly by fetching a row
        const { data, error } = await admin.from('live_qa_items').select('*').limit(1);

        // Or we can try to reload the schema cache from here:
        // You can't do NOTIFY via REST, but we can see the full error or data.
        return NextResponse.json({ 
            data, 
            error, 
            message: "Check the columns above"
        });
    } catch (e: any) {
        return NextResponse.json({ error: e.message || 'Error' }, { status: 500 });
    }
}
