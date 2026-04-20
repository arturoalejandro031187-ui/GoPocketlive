import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { fetchGocoinBalance } from '@/lib/gocoins/balance';

export const dynamic = 'force-dynamic';

/** Catálogo local de packs (fuente de verdad del precio) */
const PACK_CATALOG: Record<string, { name: string; price_coins: number }> = {
    'capybaras-pack-v1':  { name: 'Pack Capibaras',   price_coins: 499 },
    'neon-vibes-v1':      { name: 'Neon Vibes',        price_coins: 250 },
    'luxury-gold-v1':     { name: 'Luxury Gold',       price_coins: 500 },
    'gatitos-3d-v1':      { name: 'Gatitos 3D',        price_coins: 499 },
    'pixel-pack-v1':      { name: 'Pixel Retro',       price_coins: 499 },
    'cat-pack-v1':        { name: 'Caty Kawaii',       price_coins: 499 },
    'kawaii-yellow-v1':   { name: 'Kawaii Faces',      price_coins: 499 },
    'chetitos-pack-v1':   { name: 'Pack Chetitos',     price_coins: 499 },
};

/**
 * POST /api/emojis/purchase
 * body: { pack_id: string }
 * 
 * 1. Valida pack y precio
 * 2. Verifica que el usuario NO ya tenga el pack
 * 3. Débita GoCoins via RPC gocoin_apply_delta (delta negativo)
 * 4. Guarda en user_owned_emoji_packs
 */
export async function POST(req: NextRequest) {
    try {
        const auth = await requireAuth(req);
        const userId = auth.effectiveUserId;
        const admin = supabaseLiveDataAdmin();
        const body = await req.json().catch(() => ({}));

        const packId = typeof body.pack_id === 'string' ? body.pack_id.trim() : '';
        const pack = PACK_CATALOG[packId];
        if (!pack) {
            return NextResponse.json({ error: 'Pack no válido' }, { status: 400 });
        }

        // Verificar si ya lo tiene (evitar doble compra)
        const { data: existing } = await admin
            .from('user_owned_emoji_packs')
            .select('id')
            .eq('user_id', userId)
            .eq('pack_id', packId)
            .maybeSingle();

        if (existing) {
            // Ya lo posee — devolver balance sin cobrar
            const balance = await fetchGocoinBalance(admin, userId);
            return NextResponse.json({ ok: true, already_owned: true, balance });
        }

        // Verificar saldo suficiente
        const currentBalance = await fetchGocoinBalance(admin, userId);
        if (currentBalance < pack.price_coins) {
            return NextResponse.json(
                {
                    error: `GoCoins insuficientes. Tienes ${currentBalance} y el pack cuesta ${pack.price_coins}.`,
                    code: 'INSUFFICIENT_GOCOINS',
                    balance: currentBalance,
                },
                { status: 402 }
            );
        }

        // Débitar GoCoins (delta negativo)
        const { data: rpcData, error: rpcErr } = await admin.rpc('gocoin_apply_delta', {
            p_user_id: userId,
            p_delta: -pack.price_coins,
        });

        if (rpcErr) {
            console.error('[emojis/purchase] debit error', rpcErr);
            return NextResponse.json({ error: 'Error al descontar GoCoins. Inténtalo de nuevo.' }, { status: 500 });
        }

        // Guardar compra permanentemente
        const { error: insertErr } = await admin.from('user_owned_emoji_packs').insert({
            user_id: userId,
            pack_id: packId,
        });

        if (insertErr) {
            // Si falla el insert, revertir los GoCoins (p. ej. FK a auth.users en Live standalone — migración 20260512100000).
            console.error('[emojis/purchase] insert error, reverting coins', insertErr.code, insertErr.message);
            await admin.rpc('gocoin_apply_delta', { p_user_id: userId, p_delta: pack.price_coins });
            const isFk =
                insertErr.code === '23503' ||
                String(insertErr.message || '')
                    .toLowerCase()
                    .includes('foreign key');
            return NextResponse.json(
                {
                    error: isFk
                        ? 'No se pudo registrar el pack; tus GoCoins se devolvieron. Cierra sesión, vuelve a entrar e inténtalo de nuevo.'
                        : 'Error al guardar la compra. Se revirtió el débito.',
                },
                { status: 500 }
            );
        }

        const raw = rpcData as unknown;
        const newBalance = typeof raw === 'string' ? parseInt(raw, 10) : Math.floor(Number(raw));

        return NextResponse.json({
            ok: true,
            pack_id: packId,
            pack_name: pack.name,
            price_paid: pack.price_coins,
            new_balance: Number.isFinite(newBalance) ? newBalance : currentBalance - pack.price_coins,
        });

    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: 'Debes iniciar sesión para comprar.' }, { status: 401 });
        }
        console.error('[emojis/purchase]', e);
        return NextResponse.json({ error: 'Error interno del servidor' }, { status: 500 });
    }
}
