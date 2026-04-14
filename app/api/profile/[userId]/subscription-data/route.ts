import { NextRequest, NextResponse } from 'next/server';
import { supabaseAdminLive, supabaseAdminAuth } from '@/lib/supabase/multi-client';
import { getActiveUserProfileSubscription } from '@/lib/business/businessSubscription';

export const dynamic = 'force-dynamic';

// GET /api/profile/[userId]/subscription-data
// Devuelve los campos de suscripción de un perfil personal (desde Live).
// También verifica si el usuario actual (viewer) ya está suscrito.
export async function GET(
    req: NextRequest,
    { params }: { params: Promise<{ userId: string }> }
) {
    try {
        const { userId: profileId } = await params;
        const trimmedProfileId = profileId?.trim();
        if (!trimmedProfileId) return NextResponse.json({ subscription_enabled: false }, { status: 200 });

        const db = supabaseAdminLive();
        const { data, error } = await db
            .from('profiles')
            .select('subscription_enabled, subscription_benefits, subscription_price_daily, subscription_price_weekly, subscription_price_monthly, subscription_price_six_months')
            .eq('id', trimmedProfileId)
            .maybeSingle();

        if (error) {
            const msg = error.message || '';
            if (/subscription|schema cache|PGRST/i.test(msg)) {
                return NextResponse.json({ subscription_enabled: false });
            }
            return NextResponse.json({ error: msg }, { status: 500 });
        }

        // --- NUEVO: Verificar si el espectador ya está suscrito ---
        let isViewerSubscribed = false;
        const authHeader = req.headers.get('authorization');
        const token = authHeader?.replace('Bearer ', '');
        
        if (token) {
            const { data: { user } } = await supabaseAdminAuth().auth.getUser(token);
            if (user?.id) {
                const activeSub = await getActiveUserProfileSubscription(
                    db,
                    trimmedProfileId,
                    user.id
                );
                if (activeSub) isViewerSubscribed = true;
            }
        }

        return NextResponse.json({
            subscription_enabled: Boolean(data?.subscription_enabled),
            subscription_benefits: data?.subscription_benefits ?? null,
            subscription_price_daily: data?.subscription_price_daily ?? null,
            subscription_price_weekly: data?.subscription_price_weekly ?? null,
            subscription_price_monthly: data?.subscription_price_monthly ?? null,
            subscription_price_six_months: data?.subscription_price_six_months ?? null,
            is_viewer_subscribed: isViewerSubscribed,
        });
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
