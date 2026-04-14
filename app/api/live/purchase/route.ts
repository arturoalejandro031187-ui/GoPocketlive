import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';
import { WalletBridge, WALLET_BRIDGE_CONNECTIVITY_ERROR, isPocketCashBridgeConfigured } from '@/lib/bridge/wallet';
import { reserveRifaTicket } from '@/lib/rifaTickets.service';
import { ensureWalletForUser } from '@/lib/wallet/ensureWallet';
import { insertLiveChatMessage } from '@/lib/live/chat-messages-insert';
import { debitFromLedger } from '@/lib/ledger/direct';
import { loadLiveMonetizationSettings, splitGrossByFeeBps } from '@/lib/platform/liveMonetization';
import { resolvePlatformTreasuryUserIdAsync } from '@/lib/platform/treasuryResolve';
import { pocketCredit } from '@/lib/wallet/pocketTransfer';

const PODCAST_SHOUTOUT_PREFIX = '__POCKET_SHOUTOUT__|';

async function debitLocalCoins(
    admin: SupabaseClient,
    buyerId: string,
    amount: number
): Promise<{ ok: true; balance: number } | { ok: false; error: string }> {
    const ensured = await ensureWalletForUser(admin, buyerId);
    if (!ensured.ok) return { ok: false, error: ensured.message };
    const { data: w } = await admin.from('wallets').select('balance, available_balance').eq('user_id', buyerId).maybeSingle();
    const avail = Number(w?.available_balance ?? w?.balance ?? 0);
    const bal = Number(w?.balance ?? 0);
    if (!Number.isFinite(amount) || amount <= 0) return { ok: false, error: 'Monto inválido' };
    if (avail < amount) return { ok: false, error: 'Saldo insuficiente' };
    const newAvail = avail - amount;
    const newBal = bal - amount;
    const { error } = await admin
        .from('wallets')
        .update({
            balance: newBal,
            available_balance: newAvail,
            updated_at: new Date().toISOString(),
        })
        .eq('user_id', buyerId);
    if (error) return { ok: false, error: error.message };
    return { ok: true, balance: newBal };
}

/**
 * POST: Compras durante el Live — PocketCash central si está configurado y responde;
 * si no, ledger local (Supabase Live: `wallets` + RPC `send_live_gift`).
 */
export async function POST(req: NextRequest) {
    const txId = req.headers.get('x-transaction-id') || crypto.randomUUID();

    try {
        const token = req.headers.get('authorization')?.replace('Bearer ', '');
        if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

        const authAdmin = supabaseAuthAdmin();
        const adminLive = supabaseAdminLive();
        const {
            data: { user: buyer },
        } = await authAdmin.auth.getUser(token);
        if (!buyer) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

        const body = await req.json();
        const { session_id, amount, description, item_name, emoji, is_gift, gift_id, message: giftMessage, kind, ticket_number, buyer_name } =
            body;

        const isRifaPurchase = kind === 'rifa';
        const wantsGift = Boolean(is_gift);

        let finalAmount: number | null = typeof amount === 'number' ? amount : null;
        let finalItemName: string | null = typeof item_name === 'string' ? item_name : null;
        let finalEmoji: string | null = typeof emoji === 'string' ? emoji : null;
        let finalGiftId: string | null = typeof gift_id === 'string' ? gift_id : null;

        const { data: session, error: sessError } = await adminLive
            .from('live_sessions')
            .select('host_id, title')
            .eq('id', session_id)
            .single();

        if (sessError || !session) {
            return NextResponse.json({ error: 'Sesión no encontrada en Live DB' }, { status: 404 });
        }

        const seller_id = session.host_id;

        if (wantsGift && finalGiftId) {
            const { data: gift } = await adminLive
                .from('gift_catalog')
                .select('name, emoji, price_coins, is_active')
                .eq('id', finalGiftId)
                .maybeSingle();

            if (!gift || gift.is_active !== true) {
                return NextResponse.json({ error: 'Regalo inválido o inactivo' }, { status: 400 });
            }
            finalAmount = gift.price_coins;
            finalItemName = gift.name;
            finalEmoji = gift.emoji;
        }

        if (!isRifaPurchase && (!finalAmount || finalAmount <= 0)) {
            return NextResponse.json({ error: 'Monto inválido' }, { status: 400 });
        }

        const amountToCharge = Math.max(0, Number(finalAmount ?? 0));
        const needDebit = amountToCharge > 0;

        type LiveGiftSplit = { net: number; platformFee: number; treasuryUserId: string | null };
        let liveGiftSplit: LiveGiftSplit | null = null;

        if (wantsGift && amountToCharge > 0) {
            if (!finalGiftId) {
                return NextResponse.json({ error: 'Regalo: se requiere gift_id del catálogo' }, { status: 400 });
            }
            const mon = await loadLiveMonetizationSettings(adminLive);
            const { net, platformFee } = splitGrossByFeeBps(amountToCharge, mon.feeBps);
            const treasuryUserId =
                platformFee > 0.0001
                    ? await resolvePlatformTreasuryUserIdAsync({ treasuryUserId: mon.treasuryUserId })
                    : null;
            if (platformFee > 0.0001 && !treasuryUserId) {
                return NextResponse.json(
                    {
                        error:
                            'Falta cuenta de tesorería para comisiones en vivo. Configura tesorería en Admin → Monetización o el usuario en Auth del correo de tesorería.',
                    },
                    { status: 503 }
                );
            }
            liveGiftSplit = { net, platformFee, treasuryUserId };
        }

        const concept = isRifaPurchase
            ? `Rifa #${ticket_number}: ${session.title}`
            : wantsGift
              ? `Regalo: ${finalItemName}`
              : `Compra: ${finalItemName}`;

        let walletRes: { ok: boolean; balance?: number; error?: string } = { ok: true };
        let usedLocalGiftRpc = false;

        if (needDebit) {
            const pocketConfigured = isPocketCashBridgeConfigured();
            let bridgeAttempted = false;

            if (pocketConfigured) {
                bridgeAttempted = true;
                walletRes = await WalletBridge.debit(buyer.id, amountToCharge, txId, concept);
            }

            const connectivityFail =
                bridgeAttempted && !walletRes.ok && walletRes.error === WALLET_BRIDGE_CONNECTIVITY_ERROR;
            const mustUseLocalLedger = !pocketConfigured || connectivityFail;

            if (bridgeAttempted && walletRes.ok) {
                // débito central OK
            } else if (bridgeAttempted && !walletRes.ok && !connectivityFail) {
                return NextResponse.json(
                    {
                        error: walletRes.error || 'Error en validación de saldo',
                        balance: walletRes.balance,
                    },
                    { status: 400 }
                );
            } else if (mustUseLocalLedger) {
                // Fallback: Ledger directo (misma fuente de verdad, sin HTTP bridge)
                const ledgerDebit = await debitFromLedger(
                    buyer.id,
                    amountToCharge,
                    concept,
                    isRifaPurchase ? 'rifa_ticket' : wantsGift ? 'live_gift' : 'live_purchase',
                    txId
                );
                if (!ledgerDebit.ok) {
                    return NextResponse.json(
                        { error: ledgerDebit.error || 'Saldo insuficiente', balance: ledgerDebit.balance },
                        { status: 400 }
                    );
                }
                walletRes = { ok: true, balance: ledgerDebit.balance };

                // Si es regalo, registrar en Live Standalone (eventos, chat)
                if (wantsGift && finalGiftId) {
                    usedLocalGiftRpc = false; // usamos bridge path de abajo para el evento
                }
            }
        }

        if (wantsGift) {
            if (usedLocalGiftRpc) {
                if (giftMessage) {
                    await insertLiveChatMessage(adminLive, {
                        session_id,
                        user_id: buyer.id,
                        message: `🎁 ${finalEmoji} ${giftMessage}`,
                        metadata: { gift_id: finalGiftId, tx_id: txId },
                    });
                }
                return NextResponse.json({
                    ok: true,
                    message: 'Regalo enviado',
                    balance: walletRes.balance,
                });
            }

            if (liveGiftSplit && needDebit) {
                const creditHost = await pocketCredit(
                    seller_id,
                    liveGiftSplit.net,
                    `${txId}-host`,
                    `Regalo en vivo: ${finalItemName || 'Regalo'}`,
                    'live_gift'
                );
                if (!creditHost.ok) {
                    await pocketCredit(
                        buyer.id,
                        amountToCharge,
                        `${txId}-refund-live-gift`,
                        'Reembolso regalo en vivo (error al acreditar streamer)',
                        'live_gift'
                    );
                    return NextResponse.json(
                        { error: creditHost.error || 'No se pudo acreditar al streamer' },
                        { status: 500 }
                    );
                }
                if (liveGiftSplit.platformFee > 0.0001 && liveGiftSplit.treasuryUserId) {
                    const ct = await pocketCredit(
                        liveGiftSplit.treasuryUserId,
                        liveGiftSplit.platformFee,
                        `${txId}-treasury`,
                        `Comisión regalo en vivo (${finalItemName || 'Regalo'})`,
                        'live_gift'
                    );
                    if (!ct.ok) {
                        console.error('[live/purchase] CRITICAL: tesorería no acreditada; conciliar', txId, ct.error);
                    }
                }
            }

            const { data: giftEvent } = await adminLive
                .from('live_gift_events')
                .insert({
                    session_id,
                    sender_id: buyer.id,
                    streamer_id: seller_id,
                    gift_id: finalGiftId,
                    coins: finalAmount,
                    transaction_id: txId,
                    status: 'ok',
                })
                .select()
                .single();

            if (giftMessage) {
                await insertLiveChatMessage(adminLive, {
                    session_id,
                    user_id: buyer.id,
                    message: `🎁 ${finalEmoji} ${giftMessage}`,
                    metadata: { gift_id: finalGiftId, tx_id: txId },
                });
            }

            return NextResponse.json({ ok: true, message: 'Regalo enviado', gift: giftEvent });
        }

        if (isRifaPurchase) {
            await reserveRifaTicket(session_id, {
                buyer_id: buyer.id,
                buyer_name: buyer_name || 'Anónimo',
                ticket_number: Number(ticket_number),
            });
            return NextResponse.json({ ok: true, ticket_number, balance: walletRes.balance });
        }

        const isPodcastShoutout = (finalItemName || '').toLowerCase().includes('saludo pagado (podcast)');
        if (isPodcastShoutout && typeof description === 'string' && description.trim()) {
            const cleanMessage = description.trim().replace(/\s+/g, ' ').slice(0, 220);
            await insertLiveChatMessage(adminLive, {
                session_id,
                user_id: buyer.id,
                message: `${PODCAST_SHOUTOUT_PREFIX}${Math.round(finalAmount || 0)}|${cleanMessage}`,
            });
        }

        return NextResponse.json({
            ok: true,
            message: 'Operación exitosa (Bridge OK)',
            balance: walletRes.balance,
        });
    } catch (e: any) {
        console.error('[Live Bridge Error]:', e);
        return NextResponse.json({ error: e.message || 'Error en el API Bridge' }, { status: 500 });
    }
}
