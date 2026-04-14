import { NextResponse } from 'next/server';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';
import { resolveGiftMediaUrl } from '@/lib/gifts/resolveGiftMediaUrl';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function GET() {
  try {
    const admin = supabaseLiveDataAdmin();

    // is_active null → tratar como activo (filas antiguas / migraciones sin columna rellenada)
    // No pedir cooldown_ms aquí: en BD antiguas puede no existir la columna y PostgREST falla en bloque.
    const baseSelect =
      'id, name, emoji, price_coins, is_active, sort_order, rarity, animation_key, media_url';
    let { data, error } = await admin
      .from('gift_catalog')
      .select(baseSelect)
      .or('is_active.is.null,is_active.eq.true')
      .order('sort_order', { ascending: true })
      .order('price_coins', { ascending: true });

    if (error && (error.message || '').toLowerCase().includes('media_url')) {
      const fb = await admin
        .from('gift_catalog')
        .select('id, name, emoji, price_coins, is_active, sort_order, rarity, animation_key')
        .or('is_active.is.null,is_active.eq.true')
        .order('sort_order', { ascending: true })
        .order('price_coins', { ascending: true });
      error = fb.error;
      data = (fb.data || []).map((row: Record<string, unknown>) => ({ ...row, media_url: null }));
    }

    if (error) {
      console.error('[GiftCatalog] fetch error:', error);
      return NextResponse.json({ error: 'Error al obtener catálogo' }, { status: 500 });
    }

    const gifts = (data || []).map((row: Record<string, unknown>) => {
      const rawMedia = row.media_url as string | null | undefined;
      const rawAnim = row.animation_key as string | null | undefined;
      return {
        ...row,
        media_url: resolveGiftMediaUrl(rawMedia),
        animation_key:
          rawAnim && /^\//.test(rawAnim.trim()) ? resolveGiftMediaUrl(rawAnim) : rawAnim,
      };
    });

    return NextResponse.json({ ok: true, gifts });
  } catch (e: any) {
    console.error('[GiftCatalog] internal error:', e);
    return NextResponse.json({ error: 'Error interno' }, { status: 500 });
  }
}

