import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { headers } from 'next/headers';
import { buildChannelVideoWatchMetadata } from '@/lib/og/channelVideoMetadata';
import { loadPublicUserVideoForWatchPage } from '@/lib/storage/loadPublicUserVideoForWatchPage';
import { ShareButton } from './ShareButton';
import { WatchMediaWithStats } from './WatchMediaWithStats';

const FILE_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata(props: { params: Promise<{ fileId: string }> }): Promise<Metadata> {
    const { fileId } = await props.params;
    const id = decodeURIComponent(fileId || '').trim().toLowerCase();
    if (!FILE_UUID_RE.test(id)) {
        return { title: 'GoPocket Live' };
    }
    const row = await loadPublicUserVideoForWatchPage(id);
    if (!row) {
        return { title: 'GoPocket Live', robots: { index: false, follow: false } };
    }
    return await buildChannelVideoWatchMetadata(row);
}

export default async function CanalVideoWatchPage(props: { params: Promise<{ fileId: string }> }) {
    const { fileId } = await props.params;
    const id = decodeURIComponent(fileId || '').trim().toLowerCase();
    if (!FILE_UUID_RE.test(id)) notFound();

    const row = await loadPublicUserVideoForWatchPage(id);
    if (!row) notFound();

    const canalHref = `/canal/${encodeURIComponent(row.userId)}`;
    const headline = row.title?.trim() || (row.isVideo ? 'Vídeo' : 'Audio');

    return (
        <div className="min-h-0 flex-1 overflow-y-auto bg-gradient-to-b from-[#07040f] to-[#1a0b2e] text-white">
            <div className="mx-auto max-w-3xl px-4 py-10 pb-24">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-white/40">GoPocket Live</p>
                <h1 className="mt-2 text-2xl font-black leading-tight">{headline}</h1>
                {row.description?.trim() ? (
                    <p className="mt-3 text-sm text-white/70 whitespace-pre-wrap">{row.description.trim()}</p>
                ) : null}
                <p className="mt-2 text-xs text-white/50">{row.authorDisplayName}</p>

                <div className="mt-8 relative overflow-hidden rounded-2xl border border-white/10 bg-black shadow-2xl shadow-black/50 group">
                    {/* Watermark Logo */}
                    <div className="absolute top-4 right-5 z-10 pointer-events-none opacity-40 group-hover:opacity-100 transition-opacity flex items-center gap-2 bg-black/50 px-3 py-1.5 rounded-full backdrop-blur-md border border-white/5">
                        <div className="w-2.5 h-2.5 rounded-full bg-red-600 animate-pulse" />
                        <span className="text-white font-black text-xs tracking-tight drop-shadow-md">
                            GoPocket<span className="text-[#E91E63]">Live</span>
                        </span>
                    </div>
                    <WatchMediaWithStats
                        fileId={id}
                        isVideo={row.isVideo}
                        src={row.publicUrl}
                        poster={row.thumbnailUrl}
                    />
                </div>

                <div className="mt-8 flex flex-wrap items-center gap-3">
                    <ShareButton
                        url={`https://live.gopocket.com.mx/v/${id}`}
                        title={headline}
                    />
                    <Link
                        href={canalHref}
                        className="inline-flex items-center rounded-xl bg-[#E91E63] px-5 py-2.5 text-sm font-bold text-white hover:bg-pink-600"
                    >
                        Ver canal del creador
                    </Link>
                    <Link href="/" className="inline-flex items-center rounded-xl border border-white/20 px-5 py-2.5 text-sm font-semibold text-white/90 hover:bg-white/5">
                        Ir al inicio
                    </Link>
                </div>

                <p className="mt-10 text-[11px] leading-relaxed text-white/40">
                    Para compartir en redes, copia la URL de esta página (termina en{' '}
                    <span className="font-mono text-white/55">/v/…</span>
                    ), no la del archivo en el almacén (dominio r2.dev).
                </p>
            </div>
        </div>
    );
}
