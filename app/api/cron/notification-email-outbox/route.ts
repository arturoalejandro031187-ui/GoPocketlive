import { NextResponse } from 'next/server';
import { supabaseAdminLive } from '@/lib/supabase/multi-client';

export const dynamic = 'force-dynamic';

const BATCH = 40;
const PURGE_DAYS = 14;

/**
 * Procesa cola de emails y purga envíos antiguos. Proteger con CRON_SECRET (Vercel cron).
 */
export async function GET(req: Request) {
  const cronSecret = (process.env.CRON_SECRET || '').trim();
  if (cronSecret) {
    const expected = `Bearer ${cronSecret}`;
    const authHeader = req.headers.get('authorization') || '';
    if (authHeader !== expected) {
      return new NextResponse('Unauthorized', { status: 401 });
    }
  }

  const resendKey = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.RESEND_FROM_EMAIL || 'GoPocket Live <noreply@gopocket.com.mx>').trim();

  const admin = supabaseAdminLive();
  const results = { sent: 0, failed: 0, purged: 0 };

  if (resendKey) {
    const { data: pending, error: qErr } = await admin
      .from('notification_email_outbox')
      .select('id, user_id, payload, attempts')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(BATCH);

    if (!qErr && pending?.length) {
      for (const row of pending) {
        const p = (row.payload || {}) as Record<string, unknown>;
        const to = typeof p.to === 'string' ? p.to : null;
        const subject = typeof p.subject === 'string' ? p.subject : 'GoPocket Live';
        const html = typeof p.html === 'string' ? p.html : '<p>Notificación</p>';
        if (!to) {
          await admin
            .from('notification_email_outbox')
            .update({
              status: 'failed',
              last_error: 'missing to',
              attempts: (row.attempts || 0) + 1,
            })
            .eq('id', row.id);
          results.failed++;
          continue;
        }

        try {
          const r = await fetch('https://api.resend.com/emails', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${resendKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ from, to, subject, html }),
          });
          if (!r.ok) {
            const txt = await r.text();
            throw new Error(txt || r.statusText);
          }
          await admin
            .from('notification_email_outbox')
            .update({ status: 'sent', sent_at: new Date().toISOString(), last_error: null })
            .eq('id', row.id);
          results.sent++;
        } catch (e: unknown) {
          const msg = e instanceof Error ? e.message : String(e);
          await admin
            .from('notification_email_outbox')
            .update({
              status: (row.attempts || 0) >= 4 ? 'failed' : 'pending',
              last_error: msg.slice(0, 500),
              attempts: (row.attempts || 0) + 1,
            })
            .eq('id', row.id);
          results.failed++;
        }
      }
    }
  }

  const cutoff = new Date(Date.now() - PURGE_DAYS * 86400000).toISOString();
  const { data: delData, error: delErr } = await admin
    .from('notification_email_outbox')
    .delete()
    .eq('status', 'sent')
    .lt('sent_at', cutoff)
    .select('id');
  if (!delErr && delData) results.purged = delData.length;

  return NextResponse.json({ ok: true, ...results });
}
