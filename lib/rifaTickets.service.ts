import { S3Client, GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { supabaseLiveDataAdmin } from '@/lib/supabase/multi-client';

export type RifaTicket = {
    ticket_number: number;
    buyer_name: string;
    buyer_id?: string | null;
    created_at: string;
};

const cleanEnv = (v?: string) => (v || '').replace(/[\r\n]+/g, '').trim();

const isTableMissingError = (err: any) =>
    String(err?.message || '').toLowerCase().includes("could not find the table 'public.live_rifa_tickets'".toLowerCase());

const streamToString = async (stream: any) =>
    await new Promise<string>((resolve, reject) => {
        const chunks: Buffer[] = [];
        stream.on('data', (chunk: Buffer | Uint8Array) => chunks.push(Buffer.from(chunk)));
        stream.on('error', reject);
        stream.on('end', () => resolve(Buffer.concat(chunks).toString('utf-8')));
    });

function getR2Client(): S3Client {
    return new S3Client({
        region: 'auto',
        endpoint: cleanEnv(process.env.R2_ENDPOINT),
        credentials: {
            accessKeyId: cleanEnv(process.env.R2_ACCESS_KEY_ID),
            secretAccessKey: cleanEnv(process.env.R2_SECRET_ACCESS_KEY),
        },
    });
}

const getR2TicketKey = (sessionId: string) => `live-configs/${sessionId}/rifa-tickets.json`;

async function readR2Tickets(sessionId: string): Promise<RifaTicket[]> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    if (!bucket) return [];
    try {
        const out = await getR2Client().send(new GetObjectCommand({ Bucket: bucket, Key: getR2TicketKey(sessionId) }));
        if (!out.Body) return [];
        const txt = await streamToString(out.Body);
        const parsed = JSON.parse(txt);
        if (!Array.isArray(parsed)) return [];
        return parsed
            .map((t: any) => ({
                ticket_number: Number(t?.ticket_number || 0),
                buyer_name: String(t?.buyer_name || ''),
                buyer_id: t?.buyer_id ? String(t.buyer_id) : null,
                created_at: t?.created_at ? String(t.created_at) : new Date().toISOString(),
            }))
            .filter((t: RifaTicket) => Number.isFinite(t.ticket_number) && t.ticket_number > 0 && !!t.buyer_name)
            .sort((a, b) => a.ticket_number - b.ticket_number);
    } catch (e: any) {
        if (e?.name === 'NoSuchKey' || e?.$metadata?.httpStatusCode === 404) return [];
        return [];
    }
}

async function writeR2Tickets(sessionId: string, tickets: RifaTicket[]): Promise<void> {
    const bucket = cleanEnv(process.env.R2_BUCKET_NAME);
    if (!bucket) throw new Error('R2_BUCKET_NAME no configurado');
    await getR2Client().send(
        new PutObjectCommand({
            Bucket: bucket,
            Key: getR2TicketKey(sessionId),
            Body: Buffer.from(JSON.stringify(tickets)),
            ContentType: 'application/json',
        })
    );
}

export async function getRifaTickets(sessionId: string): Promise<RifaTicket[]> {
    const admin = supabaseLiveDataAdmin();
    const { data, error } = await admin
        .from('live_rifa_tickets')
        .select('*')
        .eq('session_id', sessionId)
        .order('ticket_number', { ascending: true });
    if (!error) {
        return (data || []).map((t: any) => ({
            ticket_number: Number(t.ticket_number || 0),
            buyer_name: String(t.buyer_name || ''),
            buyer_id: t.buyer_id ? String(t.buyer_id) : t.user_id ? String(t.user_id) : null,
            created_at: t.created_at ? String(t.created_at) : new Date().toISOString(),
        }));
    }
    if (isTableMissingError(error)) return readR2Tickets(sessionId);
    throw new Error(error.message || 'No se pudieron leer boletos');
}

export type ReserveRifaTicketOptions = {
    /** Boletos importados sin comprador: se guardan con este `user_id` (p. ej. `host_id`). */
    ownerUserIdForAnonymous?: string | null;
};

export async function reserveRifaTicket(
    sessionId: string,
    ticket: Omit<RifaTicket, 'created_at'> & { created_at?: string },
    opts?: ReserveRifaTicketOptions
): Promise<void> {
    const admin = supabaseLiveDataAdmin();
    const userId = ticket.buyer_id || opts?.ownerUserIdForAnonymous || null;
    if (!userId) {
        throw new Error('No se pudo registrar el boleto: falta identificador de comprador');
    }
    const payload = {
        session_id: sessionId,
        user_id: userId,
        ticket_number: ticket.ticket_number,
        buyer_name: ticket.buyer_name,
        created_at: ticket.created_at || new Date().toISOString(),
    };
    const { error } = await admin.from('live_rifa_tickets').insert(payload as any);
    if (!error) return;
    if (!isTableMissingError(error)) throw new Error(error.message || 'No se pudo registrar boleto');

    const current = await readR2Tickets(sessionId);
    if (current.some((t) => t.ticket_number === payload.ticket_number)) {
        throw new Error('Ese número ya fue vendido, elige otro');
    }
    current.push({
        ticket_number: payload.ticket_number,
        buyer_name: payload.buyer_name,
        buyer_id: userId,
        created_at: payload.created_at,
    });
    current.sort((a, b) => a.ticket_number - b.ticket_number);
    await writeR2Tickets(sessionId, current);
}

export async function replaceRifaTickets(
    sessionId: string,
    tickets: Array<{ ticket_number: number; buyer_name: string }>,
    opts?: ReserveRifaTicketOptions
): Promise<void> {
    const ownerId = opts?.ownerUserIdForAnonymous || null;
    if (!ownerId) {
        throw new Error('Importación CSV: falta host para asociar boletos sin cuenta de comprador');
    }
    const normalized: RifaTicket[] = tickets
        .map((t) => ({
            ticket_number: Number(t.ticket_number || 0),
            buyer_name: String(t.buyer_name || '').trim(),
            buyer_id: ownerId,
            created_at: new Date().toISOString(),
        }))
        .filter((t) => Number.isFinite(t.ticket_number) && t.ticket_number > 0 && !!t.buyer_name)
        .sort((a, b) => a.ticket_number - b.ticket_number);

    const admin = supabaseLiveDataAdmin();
    const { error: delErr } = await admin.from('live_rifa_tickets').delete().eq('session_id', sessionId);
    if (!delErr) {
        if (normalized.length > 0) {
            const { error: insErr } = await admin.from('live_rifa_tickets').insert(
                normalized.map((t) => ({
                    session_id: sessionId,
                    user_id: ownerId,
                    ticket_number: t.ticket_number,
                    buyer_name: t.buyer_name,
                    created_at: t.created_at,
                })) as any
            );
            if (insErr) throw new Error(insErr.message || 'No se pudo reemplazar boletos');
        }
        return;
    }
    if (!isTableMissingError(delErr)) throw new Error(delErr.message || 'No se pudo limpiar boletos');
    await writeR2Tickets(sessionId, normalized);
}

export async function mergeRifaTickets(
    sessionId: string,
    tickets: Array<{ ticket_number: number; buyer_name: string }>,
    opts?: ReserveRifaTicketOptions
): Promise<{ inserted: number; skipped: number }> {
    const existing = await getRifaTickets(sessionId);
    const existingSet = new Set(existing.map((t) => t.ticket_number));
    const dedup = new Map<number, string>();
    for (const row of tickets) {
        const n = Number(row.ticket_number || 0);
        const name = String(row.buyer_name || '').trim().slice(0, 80);
        if (!Number.isFinite(n) || n <= 0 || !name) continue;
        if (!existingSet.has(n) && !dedup.has(n)) dedup.set(n, name);
    }
    let inserted = 0;
    for (const [ticket_number, buyer_name] of dedup.entries()) {
        await reserveRifaTicket(sessionId, { ticket_number, buyer_name, buyer_id: null }, opts);
        inserted += 1;
    }
    return { inserted, skipped: tickets.length - inserted };
}
