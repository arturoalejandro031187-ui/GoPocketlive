import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/auth/middleware';
import { supabaseAdminLedger } from '@/lib/supabase/admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { UnauthorizedError } from '@/lib/utils/errors';
import { computeGiftHeldBalances } from '@/lib/ledger/giftHeldBalance';
import { fetchGocoinBalance } from '@/lib/gocoins/balance';

const MIN_GIFT_RELEASE = 1000;
const DEFAULT_PAGE_SIZE = 15;
const MAX_PAGE_SIZE = 50;

export type MonederoPayload = {
    ok: true;
    source: 'ledger';
    balance: number;
    /** Saldo GoCoins (monedero interno en Live). */
    gocoins_balance: number;
    /** Saldo disponible para gastar (total menos regalos retenidos). */
    available: number;
    /** Regalos en vivo + publicación aún no liberados a disponible. */
    held: number;
    gift_held: number;
    is_content_creator: boolean;
    can_release_gifts: boolean;
    transactions: Array<{
        id: string;
        amount: number;
        type: string;
        description?: string;
        created_at: string;
    }>;
    page: number;
    page_size: number;
    total_transactions: number;
    total_pages: number;
};

/**
 * GET: saldo + movimientos para `/dashboard/monedero`.
 * Lee del Ledger PocketCash. `held` / `gift_held` = acumulado por regalos (live/post) menos liberaciones.
 */
export async function GET(req: NextRequest) {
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
        const isContentCreator = Boolean(profile?.content_creator_badge_at);

        const { data: wallet, error: wErr } = await ledger
            .from('wallets')
            .select('balance, status')
            .eq('user_id', userId)
            .maybeSingle();

        if (wErr) {
            console.error('[monedero/ledger] wallets:', wErr);
            return NextResponse.json({ error: wErr.message }, { status: 500 });
        }

        const balance = Number(wallet?.balance ?? 0);

        const { giftHeld, available } = await computeGiftHeldBalances(ledger, userId);
        const canReleaseGifts = isContentCreator && giftHeld >= MIN_GIFT_RELEASE;

        let gocoins_balance = 0;
        try {
            gocoins_balance = await fetchGocoinBalance(live, userId);
        } catch (gcErr) {
            console.warn('[monedero] gocoins_balance omitido', gcErr);
        }

        const sp = req.nextUrl.searchParams;
        const pageSize = Math.min(
            MAX_PAGE_SIZE,
            Math.max(5, Number(sp.get('pageSize')) || DEFAULT_PAGE_SIZE)
        );
        const page = Math.max(1, Number(sp.get('page')) || 1);
        const from = (page - 1) * pageSize;
        const to = from + pageSize - 1;

        const { count: totalTx, error: countErr } = await ledger
            .from('wallet_transactions')
            .select('*', { count: 'exact', head: true })
            .eq('wallet_id', userId);

        if (countErr) {
            console.error('[monedero/ledger] count:', countErr);
        }

        const { data: txns, error: txErr } = await ledger
            .from('wallet_transactions')
            .select('id, amount, type, concept, reference_type, created_at')
            .eq('wallet_id', userId)
            .order('created_at', { ascending: false })
            .range(from, to);

        if (txErr) {
            console.error('[monedero/ledger] wallet_transactions:', txErr);
        }

        const transactions = (txns || []).map((w: Record<string, unknown>) => ({
            id: String(w.id),
            amount: Number(w.amount),
            type: String(w.type),
            description: (w.concept as string) || String(w.type),
            created_at: String(w.created_at),
        }));

        const totalTransactions = typeof totalTx === 'number' ? totalTx : transactions.length;
        const totalPages = Math.max(1, Math.ceil(totalTransactions / pageSize));

        const payload: MonederoPayload = {
            ok: true,
            source: 'ledger',
            balance: Number.isFinite(balance) ? balance : 0,
            gocoins_balance: Number.isFinite(gocoins_balance) ? Math.max(0, Math.floor(gocoins_balance)) : 0,
            available: Number.isFinite(available) ? available : 0,
            held: Number.isFinite(giftHeld) ? giftHeld : 0,
            gift_held: Number.isFinite(giftHeld) ? giftHeld : 0,
            is_content_creator: isContentCreator,
            can_release_gifts: canReleaseGifts,
            transactions,
            page,
            page_size: pageSize,
            total_transactions: totalTransactions,
            total_pages: totalPages,
        };

        return NextResponse.json(payload);
    } catch (e: unknown) {
        if (e instanceof UnauthorizedError) {
            return NextResponse.json({ error: e.message }, { status: 401 });
        }
        const message = e instanceof Error ? e.message : 'Error';
        return NextResponse.json({ error: message }, { status: 500 });
    }
}
