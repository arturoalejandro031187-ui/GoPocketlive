import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { pocketCredit, pocketDebit } from '@/lib/wallet/pocketTransfer';
import { loadPostGiftFeeSettings, splitPostGiftCoins } from '@/lib/social/postGiftFees';
import { resolvePostGiftTreasuryUserIdAsync } from '@/lib/social/postGiftTreasuryResolve';
import { resolveGiftMediaUrl } from '@/lib/gifts/resolveGiftMediaUrl';
import { GOCOINS_GIFT_MAX, GOCOINS_GIFT_MIN } from '@/lib/gocoins/packages';

export const dynamic = 'force-dynamic';

const RECHARGE_HINT = 'Recarga saldo en PocketCash';

function displayNameFromProfile(p: { nickname?: string | null; full_name?: string | null } | null) {
  return (p?.nickname || p?.full_name || 'Usuario').trim() || 'Usuario';
}

type GiftRow = {
  id: string;
  gift_emoji: string;
  gift_name: string;
  animation_url: string | null;
  created_at: string;
  sender_id: string;
  gross_coins: number;
  value_unit?: string | null;
};

type RpcGiftRow = {
  out_gift_row_id?: string;
  out_sender_balance?: number | string;
  out_created_at?: string;
};

function parseRpcGiftRow(data: unknown): RpcGiftRow | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  return row as RpcGiftRow;
}

// GET /api/social/post-gifts?post_id= — donadores, regalos y top 3 por GoCoins donados (value_unit = gocoin)
export async function GET(req: NextRequest) {
  try {
    const postId = new URL(req.url).searchParams.get('post_id')?.trim();
    if (!postId || !/^[0-9a-f-]{36}$/i.test(postId)) {
      return NextResponse.json({ error: 'post_id inválido' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();
    const { data: rows, error } = await admin
      .from('social_post_gifts')
      .select('id, gift_emoji, gift_name, animation_url, created_at, sender_id, gross_coins, value_unit')
      .eq('post_id', postId)
      .order('created_at', { ascending: false })
      .limit(200);

    if (error) {
      console.error('[post-gifts GET]', error);
      return NextResponse.json({ error: 'No se pudieron cargar los regalos' }, { status: 500 });
    }

    const list = (rows || []) as GiftRow[];

    const senderIds = [...new Set(list.map((r) => r.sender_id).filter(Boolean))];
    const profileMap = new Map<string, { nickname?: string | null; full_name?: string | null; avatar_url?: string | null }>();
    if (senderIds.length > 0) {
      const { data: profs } = await admin
        .from('profiles')
        .select('id, nickname, full_name, avatar_url')
        .in('id', senderIds);
      for (const p of profs || []) {
        profileMap.set(String((p as { id: string }).id), p as { nickname?: string | null; full_name?: string | null; avatar_url?: string | null });
      }
    }

    const gifts = list.map((row) => {
      const donor = profileMap.get(String(row.sender_id)) || null;
      const unit = String(row.value_unit || 'pocket_mxn');
      const isGocoin = unit === 'gocoin';
      return {
        id: row.id,
        sender_id: row.sender_id,
        gift_emoji: row.gift_emoji,
        gift_name: row.gift_name,
        animation_url: isGocoin ? null : resolveGiftMediaUrl(row.animation_url),
        created_at: row.created_at,
        value_unit: unit,
        amount_gocoins: isGocoin ? Math.floor(Number(row.gross_coins)) || 0 : null,
        donor: {
          display_name: displayNameFromProfile(donor),
          avatar_url: donor?.avatar_url ?? null,
        },
      };
    });

    const gocoinOnly = list.filter((r) => String(r.value_unit || 'pocket_mxn') === 'gocoin');

    const agg = new Map<string, { total_coins: number; gift_count: number; latest_at: string }>();
    for (const row of gocoinOnly) {
      const sid = String(row.sender_id);
      const g = Number(row.gross_coins);
      const coins = Number.isFinite(g) && g > 0 ? Math.floor(g) : 0;
      const prev = agg.get(sid);
      if (!prev) {
        agg.set(sid, { total_coins: coins, gift_count: 1, latest_at: String(row.created_at) });
      } else {
        prev.total_coins += coins;
        prev.gift_count += 1;
      }
    }

    const rankingEntries = [...agg.entries()].map(([sender_id, v]) => ({
      sender_id,
      total_coins: v.total_coins,
      gift_count: v.gift_count,
      latest_at: v.latest_at,
    }));

    rankingEntries.sort((a, b) => {
      if (b.total_coins !== a.total_coins) return b.total_coins - a.total_coins;
      if (b.gift_count !== a.gift_count) return b.gift_count - a.gift_count;
      return new Date(b.latest_at).getTime() - new Date(a.latest_at).getTime();
    });

    const ranking = rankingEntries.slice(0, 3).map((e, idx) => {
      const donor = profileMap.get(e.sender_id) || null;
      return {
        rank: idx + 1,
        sender_id: e.sender_id,
        total_coins: e.total_coins,
        gift_count: e.gift_count,
        value_unit: 'gocoin' as const,
        donor: {
          display_name: displayNameFromProfile(donor),
          avatar_url: donor?.avatar_url ?? null,
        },
      };
    });

    return NextResponse.json({
      ok: true,
      gifts,
      ranking,
      gift_events_count: list.length,
    });
  } catch (e: unknown) {
    console.error('[post-gifts GET]', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

// POST /api/social/post-gifts — regalo catálogo (PocketCash, legacy) o donación GoCoins (gocoins)
export async function POST(req: NextRequest) {
  const txId = req.headers.get('x-transaction-id') || crypto.randomUUID();

  try {
    const token = req.headers.get('authorization')?.replace('Bearer ', '');
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const authAdmin = supabaseAuthAdmin();
    const {
      data: { user: sender },
    } = await authAdmin.auth.getUser(token);
    if (!sender) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const body = await req.json().catch(() => ({}));
    const postId = typeof body.post_id === 'string' ? body.post_id.trim() : '';
    const giftIdRaw = typeof body.gift_id === 'string' ? body.gift_id.trim() : '';
    const rawGc = body.gocoins ?? body.amount_gocoins;

    if (!postId || !/^[0-9a-f-]{36}$/i.test(postId)) {
      return NextResponse.json({ error: 'post_id inválido' }, { status: 400 });
    }

    const hasValidGiftId = /^[0-9a-f-]{36}$/i.test(giftIdRaw);
    const gcParsed =
      rawGc === undefined || rawGc === null || String(rawGc).trim() === ''
        ? NaN
        : Math.floor(Number(typeof rawGc === 'string' ? rawGc.trim() : rawGc));
    const hasGocoins = Number.isFinite(gcParsed);

    if (hasValidGiftId && hasGocoins) {
      return NextResponse.json({ error: 'Usa gift_id (catálogo) o gocoins, no ambos a la vez' }, { status: 400 });
    }
    if (!hasValidGiftId && !hasGocoins) {
      return NextResponse.json({ error: 'Indica gift_id del catálogo o la cantidad en gocoins' }, { status: 400 });
    }

    const admin = supabaseLiveDataAdmin();

    const { data: post, error: postErr } = await admin.from('social_posts').select('id, user_id').eq('id', postId).maybeSingle();

    if (postErr || !post) {
      return NextResponse.json({ error: 'Publicación no encontrada' }, { status: 404 });
    }

    const recipientId = String(post.user_id);
    if (recipientId === sender.id) {
      return NextResponse.json({ error: 'No puedes enviarte un regalo a ti mismo en tu propio post' }, { status: 400 });
    }

    /* ---------- GoCoins ---------- */
    if (hasGocoins) {
      const amount = gcParsed;
      if (amount < GOCOINS_GIFT_MIN || amount > GOCOINS_GIFT_MAX) {
        return NextResponse.json(
          { error: `Cantidad inválida. Debe estar entre ${GOCOINS_GIFT_MIN} y ${GOCOINS_GIFT_MAX.toLocaleString('es-MX')} GoCoins` },
          { status: 400 }
        );
      }

      const { data: rpcData, error: rpcErr } = await admin.rpc('gocoin_transfer_post_gift', {
        p_post_id: postId,
        p_sender_id: sender.id,
        p_recipient_id: recipientId,
        p_amount: amount,
      });

      if (rpcErr) {
        const msg = rpcErr.message || '';
        const insufficient = msg.includes('INSUFFICIENT_GOCOINS');
        console.error('[post-gifts] gocoin rpc', rpcErr);
        return NextResponse.json(
          {
            error: insufficient ? 'Saldo insuficiente en GoCoins' : msg || 'No se pudo completar la donación',
            code: insufficient ? 'INSUFFICIENT_GOCOINS' : 'GOCOIN_TRANSFER_FAILED',
            recharge_hint: insufficient ? 'Compra GoCoins en Tienda GoCoins o recibe donaciones' : undefined,
          },
          { status: insufficient ? 402 : 400 }
        );
      }

      const rpcRow = parseRpcGiftRow(rpcData);
      const giftRowId = rpcRow?.out_gift_row_id;
      const balRaw = rpcRow?.out_sender_balance;
      const gocoinsBalance =
        typeof balRaw === 'string' ? parseInt(balRaw, 10) : Math.floor(Number(balRaw ?? 0));
      const createdAt = typeof rpcRow?.out_created_at === 'string' ? rpcRow.out_created_at : null;

      if (giftRowId) {
        try {
          await admin.from('social_comments').insert({
            post_id: postId,
            user_id: sender.id,
            body: `🪙 DONÓ ${amount.toLocaleString('es-MX')} GOCOINS`,
          });
        } catch (commentErr) {
          console.error('[post-gifts] gocoin auto-comment', commentErr);
        }

        try {
          const [uA, uB] = sender.id < recipientId ? [sender.id, recipientId] : [recipientId, sender.id];
          let conversationId: string | null = null;
          const { data: existing } = await admin
            .from('dm_direct_peers')
            .select('conversation_id')
            .eq('user_a', uA)
            .eq('user_b', uB)
            .maybeSingle();

          if (existing?.conversation_id) {
            conversationId = existing.conversation_id;
          } else {
            const { data: newConv, error: cErr } = await admin
              .from('dm_conversations')
              .insert({ kind: 'direct', created_by: sender.id })
              .select('id')
              .single();

            if (newConv && !cErr) {
              conversationId = newConv.id;
              await admin.from('dm_direct_peers').insert({ user_a: uA, user_b: uB, conversation_id: conversationId });
              await admin.from('dm_conversation_members').insert([
                { conversation_id: conversationId, user_id: sender.id },
                { conversation_id: conversationId, user_id: recipientId },
              ]);
            }
          }

          if (conversationId) {
            await admin.from('dm_messages').insert({
              conversation_id: conversationId,
              sender_id: sender.id,
              body: `🪙 Te donó ${amount.toLocaleString('es-MX')} GoCoins en una publicación.`,
            });
          }
        } catch (dmErr) {
          console.error('[post-gifts] gocoin DM', dmErr);
        }
      }

      return NextResponse.json({
        ok: true,
        mode: 'gocoin' as const,
        gocoins_balance: Number.isFinite(gocoinsBalance) ? gocoinsBalance : null,
        gift_event: giftRowId ? { id: giftRowId, created_at: createdAt } : null,
      });
    }

    /* ---------- Catálogo PocketCash (legacy) ---------- */
    const giftId = giftIdRaw;
    const { data: gift, error: giftErr } = await admin
      .from('gift_catalog')
      .select('id, name, emoji, price_coins, is_active, media_url, animation_key')
      .eq('id', giftId)
      .maybeSingle();

    if (giftErr || !gift || gift.is_active === false) {
      return NextResponse.json({ error: 'Regalo inválido o inactivo' }, { status: 400 });
    }

    const gross = Number(gift.price_coins);
    if (!Number.isFinite(gross) || gross <= 0) {
      return NextResponse.json({ error: 'Precio de regalo inválido' }, { status: 400 });
    }

    const feeSettings = await loadPostGiftFeeSettings(admin);
    const { platformFeeCoins, feeIvaCoins, recipientNetCoins, treasuryTotalCoins } = splitPostGiftCoins(
      gross,
      feeSettings.feeBps,
      feeSettings.ivaOnFeeBps
    );
    const treasuryUserId = await resolvePostGiftTreasuryUserIdAsync(feeSettings);
    if (treasuryTotalCoins > 0.0001 && !treasuryUserId) {
      return NextResponse.json(
        {
          error:
            'Falta cuenta de tesorería para comisiones. Configúrala en Admin → Monetización, define POST_GIFT_TREASURY_USER_ID, o asegura que exista en Auth el usuario del correo de tesorería (POST_GIFT_TREASURY_USER_EMAIL o arturoalejandro031187@gmail.com).',
        },
        { status: 503 }
      );
    }

    const animationUrl =
      (typeof gift.media_url === 'string' && gift.media_url.trim()) ||
      (typeof gift.animation_key === 'string' &&
      (gift.animation_key.startsWith('http') || gift.animation_key.startsWith('/'))
        ? gift.animation_key.trim()
        : null);

    const conceptDebit = `Regalo en post: ${gift.name}`;
    const debit = await pocketDebit(sender.id, gross, txId, conceptDebit, 'post_gift');
    if (!debit.ok) {
      const insufficient =
        (debit.error || '').toLowerCase().includes('saldo') || (debit.error || '').toLowerCase().includes('insufficient');
      return NextResponse.json(
        {
          error: debit.error || 'No se pudo cobrar el regalo',
          code: insufficient ? 'INSUFFICIENT_FUNDS' : 'DEBIT_FAILED',
          balance: debit.balance,
          recharge_hint: RECHARGE_HINT,
        },
        { status: insufficient ? 402 : 400 }
      );
    }

    const creditRecipient = await pocketCredit(
      recipientId,
      recipientNetCoins,
      `${txId}-to-author`,
      `Regalo recibido en publicación (${gift.name})`,
      'post_gift'
    );
    if (!creditRecipient.ok) {
      await pocketCredit(sender.id, gross, `${txId}-refund-debit`, 'Reembolso regalo (error al acreditar autor)', 'post_gift');
      return NextResponse.json({ error: creditRecipient.error || 'No se pudo acreditar al creador' }, { status: 500 });
    }

    if (treasuryTotalCoins > 0.0001 && treasuryUserId) {
      const creditTreasury = await pocketCredit(
        treasuryUserId,
        treasuryTotalCoins,
        `${txId}-platform`,
        `Comisión regalo post (${gift.name})`,
        'post_gift'
      );
      if (!creditTreasury.ok) {
        console.error('[post-gifts] CRITICAL: tesorería no acreditada; conciliar manualmente', txId, creditTreasury.error);
      }
    }

    const { data: inserted, error: insErr } = await admin
      .from('social_post_gifts')
      .insert({
        post_id: postId,
        sender_id: sender.id,
        recipient_id: recipientId,
        gift_id: giftId,
        gift_name: gift.name,
        gift_emoji: gift.emoji || '🎁',
        animation_url: animationUrl,
        gross_coins: gross,
        platform_fee_coins: platformFeeCoins,
        fee_iva_coins: feeIvaCoins,
        recipient_net_coins: recipientNetCoins,
        value_unit: 'pocket_mxn',
      })
      .select('id, created_at')
      .single();

    if (insErr) {
      console.error('[post-gifts] insert failed after ledger OK', insErr, txId);
    } else {
      try {
        const giftLabel = String(gift?.name ?? 'Regalo').trim() || 'Regalo';
        await admin.from('social_comments').insert({
          post_id: postId,
          user_id: sender.id,
          body: `🎁 REGALÓ ${giftLabel.toUpperCase()} ($${Number(gift.price_coins).toFixed(2)} MXN)`,
        });
      } catch (commentErr) {
        console.error('[post-gifts] failed to insert auto-comment', commentErr);
      }

      try {
        const [uA, uB] = sender.id < recipientId ? [sender.id, recipientId] : [recipientId, sender.id];

        let conversationId: string | null = null;
        const { data: existing } = await admin
          .from('dm_direct_peers')
          .select('conversation_id')
          .eq('user_a', uA)
          .eq('user_b', uB)
          .maybeSingle();

        if (existing?.conversation_id) {
          conversationId = existing.conversation_id;
        } else {
          const { data: newConv, error: cErr } = await admin
            .from('dm_conversations')
            .insert({ kind: 'direct', created_by: sender.id })
            .select('id')
            .single();

          if (newConv && !cErr) {
            conversationId = newConv.id;
            await admin.from('dm_direct_peers').insert({ user_a: uA, user_b: uB, conversation_id: conversationId });
            await admin.from('dm_conversation_members').insert([
              { conversation_id: conversationId, user_id: sender.id },
              { conversation_id: conversationId, user_id: recipientId },
            ]);
          }
        }

        if (conversationId) {
          const giftLabel = String(gift?.name ?? 'Regalo').trim() || 'Regalo';
          const { data: msg, error: mErr } = await admin
            .from('dm_messages')
            .insert({
              conversation_id: conversationId,
              sender_id: sender.id,
              body: `🎁 ¡Te envió un regalo: ${giftLabel}!`,
            })
            .select('id')
            .single();

          if (msg && !mErr && animationUrl) {
            await admin.from('dm_message_attachments').insert({
              message_id: msg.id,
              kind: 'image',
              url: animationUrl,
              meta: {
                is_gift: true,
                gift_id: giftId,
                gift_name: gift.name,
                gift_emoji: gift.emoji || '🎁',
                post_id: postId,
                post_gift_event_id: inserted.id,
                gross_coins: gross,
                sender_display_hint: displayNameFromProfile(null),
              },
            });
          }
        }
      } catch (dmErr) {
        console.error('[post-gifts] Best-effort DM delivery failed', dmErr);
      }
    }

    return NextResponse.json({
      ok: true,
      mode: 'pocket_mxn' as const,
      balance: debit.balance,
      gift_event: inserted,
    });
  } catch (e: unknown) {
    console.error('[post-gifts POST]', e);
    return NextResponse.json({ error: e instanceof Error ? e.message : 'Error interno' }, { status: 500 });
  }
}
