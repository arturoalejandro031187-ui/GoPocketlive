'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Globe } from 'lucide-react';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ContentCreatorBadgeIcon } from '@/components/social/ProfileCreatorBadge';
import { FeedLiveHlsEmbed, livekitSessionThumbUrl } from '@/components/social/FeedLiveHlsEmbed';

export interface PublicLiveFeedCardProps {
    sessionId: string;
    title: string;
    thumbnailUrl: string | null;
    viewerCount: number;
    startedAt: string | null;
    hostId: string;
    hostName: string;
    hostNickname: string | null;
    hostAvatar: string | null;
    hostAvatarRingColor?: string | null;
    showCreatorBadge?: boolean;
    eventTypeLabel: string;
    eventTypeColor: string;
    EventTypeIcon: LucideIcon;
    /** Si viene, el enlace del host apunta a `/negocio/{handle}` (muro de empresa) en lugar de `/perfil/`. */
    businessHandle?: string | null;
    /** URL HLS del egress activo (para preview de video muted en el feed) */
    egressHlsUrl?: string | null;
}

function liveElapsedLabel(startedAt: string | null): string {
    if (!startedAt) return 'En vivo';
    const m = Math.floor((Date.now() - new Date(startedAt).getTime()) / 60000);
    if (!Number.isFinite(m) || m < 0) return 'En vivo';
    /** Evita “hace 200 h” por fechas corruptas o reloj: mostrar genérico */
    if (m > 48 * 60) return 'En vivo';
    if (m < 1) return 'En vivo ahora';
    if (m < 60) return `En vivo · hace ${m} min`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `En vivo · hace ${h} h ${rem} min` : `En vivo · hace ${h} h`;
}

/**
 * Bloque tipo “publicación” (estilo Facebook) para un live con acceso público en el feed.
 */
export function PublicLiveFeedCard({
    sessionId,
    title,
    thumbnailUrl,
    viewerCount,
    startedAt,
    hostId,
    hostName,
    hostNickname,
    hostAvatar,
    hostAvatarRingColor,
    showCreatorBadge = false,
    eventTypeLabel,
    eventTypeColor,
    EventTypeIcon,
    businessHandle = null,
    egressHlsUrl = null,
}: PublicLiveFeedCardProps) {
    const profileHref = businessHandle?.trim()
        ? `/negocio/${encodeURIComponent(businessHandle.replace(/^@+/, ''))}`
        : `/perfil/${encodeURIComponent(hostId)}`;
    const ring = normalizeAvatarRingColor(hostAvatarRingColor);
    const initial = hostName[0]?.toUpperCase() || '?';

    return (
        <article className="bg-white rounded-2xl shadow-sm border border-gray-100 hover:shadow-md transition-shadow overflow-hidden">
            <div className="flex items-center gap-3 px-4 pt-4 pb-2">
                <Link href={profileHref} className="flex-shrink-0">
                    <ProfileAvatarRingFrame
                        variant="profile"
                        colorKey={ring}
                        className="h-10 w-10 text-gray-700 shadow-sm text-sm font-bold"
                    >
                        {hostAvatar ? (
                            <img src={hostAvatar} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                        ) : (
                            initial
                        )}
                    </ProfileAvatarRingFrame>
                </Link>
                <div className="flex-1 min-w-0">
                    <Link href={profileHref} className="group block">
                        <p className="font-semibold text-sm text-gray-900 group-hover:text-[#E91E63] transition-colors flex items-center gap-1.5 flex-wrap">
                            <span>{hostName}</span>
                            {showCreatorBadge ? <ContentCreatorBadgeIcon size="md" /> : null}
                        </p>
                        {hostNickname ? (
                            <p className="text-[11px] text-gray-400 font-medium group-hover:underline">
                                @{hostNickname.replace(/^@/, '')}
                            </p>
                        ) : null}
                    </Link>
                    <p className="text-[11px] text-gray-400 mt-0.5 flex items-center gap-1.5 flex-wrap">
                        <span className="inline-flex items-center gap-1 text-red-600 font-semibold">
                            <span className="w-1.5 h-1.5 bg-red-500 rounded-full animate-pulse" aria-hidden />
                            {liveElapsedLabel(startedAt)}
                        </span>
                        <span className="text-gray-300">·</span>
                        <span className="inline-flex items-center gap-1">
                            <Globe className="w-3 h-3" aria-hidden />
                            Público
                        </span>
                    </p>
                </div>
            </div>

            <div className="px-4 pb-3">
                <p className="text-[15px] text-gray-900 font-semibold leading-snug">{title}</p>
                <div
                    className="mt-2 inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-1 rounded-lg"
                    style={{ color: eventTypeColor, background: `${eventTypeColor}18` }}
                >
                    <EventTypeIcon className="w-3.5 h-3.5 shrink-0" />
                    {eventTypeLabel}
                </div>
            </div>

            {/* Miniatura + enlace; el vídeo WebRTC/HLS está en /live/[id] */}
            <FeedLiveHlsEmbed
                sessionId={sessionId}
                posterUrl={thumbnailUrl ?? livekitSessionThumbUrl(sessionId)}
                egressHlsUrl={egressHlsUrl ?? null}
                viewerCount={viewerCount}
            />
        </article>
    );
}
