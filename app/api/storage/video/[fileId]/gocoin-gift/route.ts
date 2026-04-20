import { NextRequest, NextResponse } from 'next/server';
import { supabaseAuthAdmin } from '@/lib/supabase/auth-admin';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { GOCOINS_GIFT_MAX, GOCOINS_GIFT_MIN } from '@/lib/gocoins/packages';

export const dynamic = 'force-dynamic';

function parseRpcGiftRow(data: unknown): {
  out_gift_row_id?: string;
  out_sender_balance?: number | string;
  out_created_at?: string;
} | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== 'object') return null;
  return row as { out_gift_row_id?: string; out_sender_balance?: number | string; out_created_at?: string };
}

/**
 * POST /api/storage/video/:fileId/gocoin-gift
 * Donación GoCoins al dueño del archivo de almacén (canal) sin necesidad de post en el muro.
 */
export async function POST(req: NextRequest, ctx: { params: Promise<{ fileId: string }> }) {
  try {
    const token = req.headers.get('authorization')?.replace(/^Bearer\s+/i, '')?.trim();
    if (!token) return NextResponse.json({ error: 'No autorizado' }, { status: 401 });

    const authAdmin = supabaseAuthAdmin();
    const {
      data: { user: sender },
    } = await authAdmin.auth.getUser(token);
    if (!sender) return NextResponse.json({ error: 'Usuario no encontrado' }, { status: 401 });

    const { fileId } = await ctx.params;
    const id = String(fileId || '').trim();
    if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
      return NextResponse.json({ error: 'file_id inválido' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const rawGc = body.gocoins ?? body.amount_gocoins;
    const gcParsed =
      rawGc === undefined || rawGc === null || String(rawGc).trim() === ''
        ? NaN
        : Math.floor(Number(typeof rawGc === 'string' ? rawGc.trim() : rawGc));
    if (!Number.isFinite(gcParsed)) {
      return NextResponse.json({ error: 'Indica la cantidad en gocoins' }, { status: 400 });
    }
    const amount = gcParsed;
    if (amount < GOCOINS_GIFT_MIN || amount > GOCOINS_GIFT_MAX) {
      return NextResponse.json(
        {
          error: `Cantidad inválida. Debe estar entre ${GOCOINS_GIFT_MIN} y ${GOCOINS_GIFT_MAX.toLocaleString('es-MX')} GoCoins`,
        },
        { status: 400 },
      );
    }

    const admin = supabaseLiveDataAdmin();
    const { data: file, error: fErr } = await admin
      .from('user_video_files')
      .select('id, user_id')
      .eq('id', id)
      .maybeSingle();

    if (fErr || !file?.user_id) {
      return NextResponse.json({ error: 'Vídeo no encontrado' }, { status: 404 });
    }

    const recipientId = String(file.user_id);
    if (recipientId === sender.id) {
      return NextResponse.json({ error: 'No puedes donarte GoCoins a ti mismo en tu propio contenido' }, { status: 400 });
    }

    const { data: rpcData, error: rpcErr } = await admin.rpc('gocoin_transfer_channel_video_gift', {
      p_video_file_id: id,
      p_sender_id: sender.id,
      p_recipient_id: recipientId,
      p_amount: amount,
    });

    if (rpcErr) {
      const msg = rpcErr.message || '';
      const insufficient = msg.includes('INSUFFICIENT_GOCOINS');
      console.error('[gocoin-gift] rpc', rpcErr);
      return NextResponse.json(
        {
          error: insufficient ? 'Saldo insuficiente en GoCoins' : msg || 'No se pudo completar la donación',
          code: insufficient ? 'INSUFFICIENT_GOCOINS' : 'GOCOIN_TRANSFER_FAILED',
          recharge_hint: insufficient ? 'Compra GoCoins en Tienda GoCoins o recibe donaciones' : undefined,
        },
        { status: insufficient ? 402 : 400 },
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
            body: `🪙 Te donó ${amount.toLocaleString('es-MX')} GoCoins en tu canal de vídeos.`,
          });
        }
      } catch (dmErr) {
        console.error('[gocoin-gift] DM', dmErr);
      }
    }

    return NextResponse.json({
      ok: true,
      mode: 'gocoin_channel' as const,
      gocoins_balance: Number.isFinite(gocoinsBalance) ? gocoinsBalance : null,
      gift_event: giftRowId ? { id: giftRowId, created_at: createdAt } : null,
    });
  } catch (e: unknown) {
    console.error('[gocoin-gift POST]', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}
