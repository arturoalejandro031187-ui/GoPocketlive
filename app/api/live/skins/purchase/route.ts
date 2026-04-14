import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { debitFromLedger } from '@/lib/ledger/direct';
import { loadLiveMonetizationSettings } from '@/lib/platform/liveMonetization';
import { resolvePlatformTreasuryUserIdAsync } from '@/lib/platform/treasuryResolve';
import { pocketCredit } from '@/lib/wallet/pocketTransfer';

/**
 * POST: Comprar una skin para el streamer
 * Ruta dedicada: /api/live/skins/purchase
 * El débito del comprador y el crédito al maestro van al Ledger centralizado (PocketCash).
 * El registro de propiedad sigue en el proyecto Live Standalone.
 */
export async function POST(req: NextRequest) {
    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const admin = supabaseLiveDataAdmin();
        const { data: { user } } = await authAdmin.auth.getUser(token);
        if (!user) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const { skin_id, session_id } = await req.json();
        if (!skin_id) return NextResponse.json({ error: 'ID de skin requerido' }, { status: 400 });

        const mon = await loadLiveMonetizationSettings(admin);
        const treasuryUserId = await resolvePlatformTreasuryUserIdAsync({ treasuryUserId: mon.treasuryUserId });
        if (!treasuryUserId) {
            return NextResponse.json({ error: 'Cuenta tesorería no configurada (Admin → Monetización o Auth)' }, { status: 503 });
        }

        // 1. Obtener datos de la skin
        const { data: skin, error: skinErr } = await admin
            .from('live_skins_catalog')
            .select('id, name, price_coins, is_active')
            .eq('id', skin_id)
            .maybeSingle();

        if (skinErr || !skin || !skin.is_active) {
            return NextResponse.json({ error: 'Skin inválida o inactiva' }, { status: 400 });
        }

        // 2. Verificar si ya la tiene
        const { data: owned } = await admin
            .from('user_owned_skins')
            .select('id')
            .eq('user_id', user.id)
            .eq('skin_id', skin_id)
            .maybeSingle();

        if (owned) {
            return NextResponse.json({ error: 'Ya posees esta skin' }, { status: 400 });
        }

        // 3. Debitar del Ledger centralizado (fuente única de verdad)
        const txRefId = `skin_${skin_id}_${user.id}_${Date.now()}`;
        const debitResult = await debitFromLedger(
            user.id,
            skin.price_coins,
            `Skin adquirida: ${skin.name}`,
            'skin_purchase',
            txRefId
        );

        if (!debitResult.ok) {
            return NextResponse.json(
                { error: debitResult.error || 'Saldo insuficiente en PocketCash', balance: debitResult.balance },
                { status: 400 }
            );
        }

        // 4. Misma tesorería que regalos / horas Live (100 % ingreso plataforma)
        const creditT = await pocketCredit(
            treasuryUserId,
            skin.price_coins,
            `${txRefId}-treasury`,
            `Venta de Skin: ${skin.name} (comprador: ${user.id})`,
            'skin_sale'
        );
        if (!creditT.ok) {
            console.error('[skins/purchase] CRITICAL: tesorería no acreditada; conciliar', txRefId, creditT.error);
        }

        // 5. Registrar propiedad en Live Standalone
        await admin.from('user_owned_skins').insert({
            user_id: user.id,
            skin_id: skin.id
        });

        // 6. Si viene session_id, activar el skin en la sesión automáticamente
        if (session_id) {
            await admin
                .from('live_sessions')
                .update({ active_skin_id: skin.id })
                .eq('id', session_id);
        }

        return NextResponse.json({
            ok: true,
            message: 'Skin comprada con éxito',
            skin_id: skin.id,
            new_balance: debitResult.balance,
        });

    } catch (e: unknown) {
        console.error('[Skin Purchase Error]:', e);
        const msg = e instanceof Error ? e.message : 'Error interno';
        return NextResponse.json({ error: msg }, { status: 500 });
    }
}
