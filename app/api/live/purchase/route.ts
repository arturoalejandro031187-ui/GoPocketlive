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
import { GOCOINS_GIFT_MAX, GOCOINS_GIFT_MIN } from '@/lib/gocoins/packages';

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
 * POST: Compras durante el Live.
 * - Regalos del catálogo (`is_gift` + `gift_id`): cobro y reparto en GoCoins (RPC `gocoin_transfer_live_gift`).
 * - Resto (rifa, productos, etc.): PocketCash central si está configurado; si no, ledger PocketCash (`debitFromLedger`).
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
            .select('host_id, title, price')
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
            const unit = Math.floor(Number(gift.price_coins));
            if (!Number.isFinite(unit) || unit < 1) {
                return NextResponse.json({ error: 'Precio de regalo inválido' }, { status: 400 });
            }
            const bodyRec = body as Record<string, unknown>;
            const qr = bodyRec.quantity ?? bodyRec.qty ?? bodyRec.gift_quantity;
            const qRaw = qr === undefined || qr === null ? 1 : Number(typeof qr === 'string' ? String(qr).trim() : qr);
            let qty = Math.floor(Number.isFinite(qRaw) && qRaw > 0 ? qRaw : 1);
            const maxByServer = Math.min(999, Math.max(1, Math.floor(GOCOINS_GIFT_MAX / unit)));
            if (qty > maxByServer) {
                return NextResponse.json(
                    { error: `Cantidad máxima para este regalo: ${maxByServer.toLocaleString('es-MX')}` },
                    { status: 400 }
                );
            }
            const gross = unit * qty;
            if (gross < GOCOINS_GIFT_MIN || gross > GOCOINS_GIFT_MAX) {
                return NextResponse.json(
                    {
                        error: `El total debe estar entre ${GOCOINS_GIFT_MIN} y ${GOCOINS_GIFT_MAX.toLocaleString('es-MX')} GoCoins`,
                    },
                    { status: 400 }
                );
            }
            finalAmount = gross;
            finalItemName = gift.name;
            finalEmoji = gift.emoji;
        }

        if (!isRifaPurchase && (!finalAmount || finalAmount <= 0)) {
            return NextResponse.json({ error: 'Monto inválido' }, { status: 400 });
        }

        const amountToCharge = Math.max(0, Number(finalAmount ?? 0));
        const needDebit = amountToCharge > 0;

        if (isRifaPurchase) {
            const livePrice = Number((session as { price?: unknown }).price ?? 0);
            if (!Number.isFinite(livePrice)) {
                return NextResponse.json({ error: 'Precio de sesión inválido' }, { status: 400 });
            }
            if (livePrice <= 0) {
                return NextResponse.json(
                    {
                        error:
                            'La participación gratuita requiere autorización del anfitrión. Usa «Pedir participar» en la boletera y espera la aprobación.',
                    },
                    { status: 403 }
                );
            }
            if (amountToCharge !== livePrice) {
                return NextResponse.json({ error: 'El monto no coincide con el precio del boleto en esta sesión.' }, { status: 400 });
            }
        }

        type LiveGiftSplit = { net: number; platformFee: number; treasuryUserId: string | null; feeBps?: number };
        let liveGiftSplit: LiveGiftSplit | null = null;

        if (wantsGift && amountToCharge > 0) {
            if (!finalGiftId) {
                return NextResponse.json({ error: 'Regalo: se requiere gift_id del catálogo' }, { status: 400 });
            }
            const mon = await loadLiveMonetizationSettings(adminLive);
            const grossInt = Math.round(amountToCharge);
            const feeInt = Math.floor((grossInt * mon.feeBps) / 10000);
            const netInt = grossInt - feeInt;
            const treasuryUserId =
                feeInt > 0 ? await resolvePlatformTreasuryUserIdAsync({ treasuryUserId: mon.treasuryUserId }) : null;
            if (feeInt > 0 && !treasuryUserId) {
                return NextResponse.json(
                    {
                        error:
                            'Falta cuenta de tesorería para comisiones en vivo. Configura tesorería en Admin → Monetización o el usuario en Auth del correo de tesorería.',
                    },
                    { status: 503 }
                );
            }
            liveGiftSplit = { net: netInt, platformFee: feeInt, treasuryUserId, feeBps: mon.feeBps };
        }

        /** Reparto neto / comisión plataforma para rifas pagadas (antes solo se debitaba al comprador). */
        let rifaMonetizationSplit: LiveGiftSplit | null = null;
        if (isRifaPurchase && amountToCharge > 0) {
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
            rifaMonetizationSplit = { net, platformFee, treasuryUserId };
        }

        const concept = isRifaPurchase
            ? `Rifa #${ticket_number}: ${session.title}`
            : wantsGift
              ? `Regalo: ${finalItemName}`
              : `Compra: ${finalItemName}`;

        let walletRes: { ok: boolean; balance?: number; error?: string } = { ok: true };
        let giftEventRow: Record<string, unknown> | null = null;

        if (needDebit) {
            if (wantsGift && finalGiftId && liveGiftSplit) {
                const txUuid = /^[0-9a-f-]{36}$/i.test(String(txId)) ? String(txId) : crypto.randomUUID();
                const { data: rpcData, error: rpcErr } = await adminLive.rpc('gocoin_transfer_live_gift', {
                    p_session_id: session_id,
                    p_sender_id: buyer.id,
                    p_streamer_id: seller_id,
                    p_gift_id: finalGiftId,
                    p_gross: Math.round(amountToCharge),
                    p_fee_bps: liveGiftSplit.feeBps,
                    p_treasury_user_id: liveGiftSplit.platformFee > 0 ? liveGiftSplit.treasuryUserId : null,
                    p_transaction_id: txUuid,
                });
                if (rpcErr) {
                    const m = rpcErr.message || '';
                    const insufficient = m.includes('INSUFFICIENT_GOCOINS');
                    return NextResponse.json(
                        {
                            error: insufficient ? 'Saldo insuficiente en GoCoins' : m || 'No se pudo enviar el regalo',
                            recharge_hint: insufficient
                                ? 'Compra GoCoins en Tienda GoCoins o recibe donaciones'
                                : undefined,
                        },
                        { status: 400 }
                    );
                }
                const rows = (rpcData ?? []) as Array<{ out_gift_event_id: string; out_sender_balance: number | string }>;
                const row0 = rows[0];
                if (!row0?.out_gift_event_id) {
                    return NextResponse.json({ error: 'No se registró el regalo (RPC sin resultado)' }, { status: 500 });
                }
                const { data: giftEvent, error: giftFetchErr } = await adminLive
                    .from('live_gift_events')
                    .select()
                    .eq('id', row0.out_gift_event_id)
                    .single();
                if (giftFetchErr || !giftEvent) {
                    console.error('[live/purchase] gift event fetch after gocoin RPC', giftFetchErr);
                    return NextResponse.json({ error: 'Regalo procesado pero no se pudo leer el evento' }, { status: 500 });
                }
                giftEventRow = giftEvent as Record<string, unknown>;
                walletRes = {
                    ok: true,
                    balance: Number(row0.out_sender_balance ?? 0),
                };
            } else {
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
                }
            }
        }

        if (wantsGift) {
            if (giftMessage) {
                await insertLiveChatMessage(adminLive, {
                    session_id,
                    user_id: buyer.id,
                    message: `🎁 ${finalEmoji} ${giftMessage}`,
                    metadata: { gift_id: finalGiftId, tx_id: txId },
                });
            }
            if (!giftEventRow) {
                return NextResponse.json({ error: 'No se registró el regalo' }, { status: 500 });
            }
            return NextResponse.json({
                ok: true,
                message: 'Regalo enviado',
                gift: giftEventRow,
                payment_unit: 'gocoin' as const,
                gocoins_balance: walletRes.balance,
            });
        }

        if (isRifaPurchase) {
            const ticketNum = Number(ticket_number);
            try {
                await reserveRifaTicket(session_id, {
                    buyer_id: buyer.id,
                    buyer_name: buyer_name || 'Anónimo',
                    ticket_number: ticketNum,
                });
            } catch (reserveErr: any) {
                if (needDebit && amountToCharge > 0) {
                    const refund = await pocketCredit(
                        buyer.id,
                        amountToCharge,
                        `${txId}-refund-rifa-reserve`,
                        'Reembolso boleto rifa (no se pudo registrar el boleto)',
                        'rifa_ticket'
                    );
                    if (!refund.ok) {
                        console.error('[live/purchase] CRITICAL: reembolso rifa falló tras error de reserva', txId, refund.error);
                    }
                }
                return NextResponse.json(
                    { error: reserveErr?.message || 'No se pudo registrar el boleto' },
                    { status: 409 }
                );
            }

            if (needDebit && rifaMonetizationSplit) {
                const creditHost = await pocketCredit(
                    seller_id,
                    rifaMonetizationSplit.net,
                    `${txId}-rifa-host`,
                    `Boleto rifa #${ticketNum}: ${session.title}`,
                    'rifa_ticket'
                );
                if (!creditHost.ok) {
                    await adminLive.from('live_rifa_tickets').delete().eq('session_id', session_id).eq('ticket_number', ticketNum);
                    const refund = await pocketCredit(
                        buyer.id,
                        amountToCharge,
                        `${txId}-refund-rifa-host`,
                        'Reembolso boleto rifa (error al acreditar al anfitrión)',
                        'rifa_ticket'
                    );
                    if (!refund.ok) {
                        console.error('[live/purchase] CRITICAL: reembolso rifa falló', txId, refund.error);
                    }
                    return NextResponse.json(
                        { error: creditHost.error || 'No se pudo acreditar al anfitrión' },
                        { status: 500 }
                    );
                }
                if (rifaMonetizationSplit.platformFee > 0.0001 && rifaMonetizationSplit.treasuryUserId) {
                    const ct = await pocketCredit(
                        rifaMonetizationSplit.treasuryUserId,
                        rifaMonetizationSplit.platformFee,
                        `${txId}-rifa-treasury`,
                        `Comisión rifa en vivo (boleto #${ticketNum})`,
                        'rifa_ticket'
                    );
                    if (!ct.ok) {
                        console.error('[live/purchase] CRITICAL: tesorería rifa no acreditada; conciliar', txId, ct.error);
                    }
                }
            }

            return NextResponse.json({ ok: true, ticket_number: ticketNum, balance: walletRes.balance });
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
