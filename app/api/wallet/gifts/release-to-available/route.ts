import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { UnauthorizedError } from '@/lib/utils/errors';
import { supabaseAdminLedger } from '@/lib/supabase/admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import {
  AVAILABLE_UNLOCK_REF,
  computeGiftHeldBalances,
  GIFT_RELEASE_REF,
} from '@/lib/ledger/giftHeldBalance';
import { creditToLedger, debitFromLedger } from '@/lib/ledger/direct';

const MIN_GIFT_RELEASE = 1000;

/**
 * POST: mueve el saldo acumulado por regalos (retenido) al saldo disponible dentro del mismo monedero PocketCash.
 * Requisitos: insignia de creador de contenido y al menos $1,000 en regalos retenidos.
 */
export async function POST(req: NextRequest) {
  try {
    const auth = await requireAuth(req);
    const userId = auth.effectiveUserId;
    const ledger = supabaseAdminLedger();
    const live = supabaseLiveDataAdmin();

    const { data: profile } = await live
      .from('profiles')
      .select('content_creator_badge_at')
      .eq('id', userId)
      .maybeSingle();

    if (!profile?.content_creator_badge_at) {
      return NextResponse.json(
        {
          error:
            'Solo creadores de contenido verificados pueden liberar regalos. Completa tu registro de creador y espera la aprobación.',
        },
        { status: 403 }
      );
    }

    const { giftHeld } = await computeGiftHeldBalances(ledger, userId);
    if (giftHeld < MIN_GIFT_RELEASE) {
      return NextResponse.json(
        { error: `Necesitas al menos $${MIN_GIFT_RELEASE.toFixed(2)} acumulados en regalos para liberar a saldo disponible.` },
        { status: 400 }
      );
    }

    const refPair = `gift-rel-${crypto.randomUUID()}`;
    const amount = giftHeld;

    const debit = await debitFromLedger(
      userId,
      amount,
      'Liberar regalos a saldo disponible',
      GIFT_RELEASE_REF,
      refPair
    );
    if (!debit.ok) {
      return NextResponse.json({ error: debit.error || 'No se pudo liberar regalos' }, { status: 400 });
    }

    const credit = await creditToLedger(
      userId,
      amount,
      'Saldo disponible (regalos liberados)',
      AVAILABLE_UNLOCK_REF,
      refPair
    );
    if (!credit.ok) {
      const rev = await creditToLedger(
        userId,
        amount,
        'Reversión: error al acreditar saldo disponible tras liberar regalos',
        'reversal',
        `${refPair}-rev`
      );
      if (!rev.ok) {
        console.error('[release-gifts] CRITICAL: falló liberación y reversión', credit.error, rev.error, userId);
      }
      return NextResponse.json({ error: 'Error al completar la liberación. Intenta de nuevo.' }, { status: 500 });
    }

    const after = await computeGiftHeldBalances(ledger, userId);
    return NextResponse.json({
      ok: true,
      released: amount,
      balance: after.balance,
      gift_held: after.giftHeld,
      available: after.available,
    });
  } catch (e: unknown) {
    if (e instanceof UnauthorizedError) {
      return NextResponse.json({ error: e.message }, { status: 401 });
    }
    const message = e instanceof Error ? e.message : 'Error';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
