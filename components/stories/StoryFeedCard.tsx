'use client';

import Image from 'next/image';
import { Play } from 'lucide-react';
import {
    normalizeAvatarRingColor,
    isBicolorRingKey,
    AVATAR_RING_HEX,
    AVATAR_RING_BICOLOR_GRADIENT,
    STORY_RING_VIEWED_GRAY,
} from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import React, { useId } from 'react';

export interface StoryFeedCardProps {
    coverUrl: string | null;
    avatarUrl: string | null;
    displayName: string;
    avatarRingColor?: string | null;
    allViewed: boolean;
    showVideoPlay?: boolean;
    onClick?: () => void;
    ariaLabel?: string;
}

/**
 * Borde de la historia como SVG para soportar colores sólidos Y gradientes bicromáticos.
 * Los colores bicromáticos necesitan un linearGradient en SVG (no soportan conic en border CSS).
 */
function StoryBorder({ colorKey, viewed, uid }: { colorKey: ReturnType<typeof normalizeAvatarRingColor>; viewed: boolean; uid: string }) {
    const BICOLOR_SVG: Record<string, [string, string]> = {
        bi_blue_pink:     ['#3b82f6', '#ec4899'],
        bi_purple_gold:   ['#a855f7', '#f59e0b'],
        bi_cyan_magenta:  ['#06b6d4', '#d946ef'],
        bi_emerald_sky:   ['#10b981', '#0ea5e9'],
        bi_orange_red:    ['#f97316', '#ef4444'],
        bi_indigo_rose:   ['#6366f1', '#f43f5e'],
        bi_lime_teal:     ['#84cc16', '#14b8a6'],
        bi_amber_violet:  ['#f59e0b', '#8b5cf6'],
    };

    const r = 12; // radio de esquinas (aprox rounded-2xl)
    const strokeW = 3;
    const half = strokeW / 2;

    if (viewed) {
        return (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-10" style={{ borderRadius: 'inherit' }}>
                <rect
                    x={half} y={half}
                    width={`calc(100% - ${strokeW}px)`}
                    height={`calc(100% - ${strokeW}px)`}
                    rx={r} ry={r}
                    fill="none"
                    stroke={STORY_RING_VIEWED_GRAY}
                    strokeWidth={strokeW}
                />
            </svg>
        );
    }

    if (isBicolorRingKey(colorKey)) {
        const [c1, c2] = BICOLOR_SVG[colorKey] ?? ['#3b82f6', '#ec4899'];
        const gradId = `story-border-${uid}`;
        return (
            <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
                <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={c1} />
                        <stop offset="100%" stopColor={c2} />
                    </linearGradient>
                </defs>
                <rect
                    x={half} y={half}
                    width={`calc(100% - ${strokeW}px)`}
                    height={`calc(100% - ${strokeW}px)`}
                    rx={r} ry={r}
                    fill="none"
                    stroke={`url(#${gradId})`}
                    strokeWidth={strokeW}
                />
            </svg>
        );
    }

    // Color sólido
    const color = AVATAR_RING_HEX[colorKey as keyof typeof AVATAR_RING_HEX] ?? '#3b82f6';
    return (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-10">
            <rect
                x={half} y={half}
                width={`calc(100% - ${strokeW}px)`}
                height={`calc(100% - ${strokeW}px)`}
                rx={r} ry={r}
                fill="none"
                stroke={color}
                strokeWidth={strokeW}
            />
        </svg>
    );
}

export function StoryFeedCard({
    coverUrl,
    avatarUrl,
    displayName,
    avatarRingColor,
    allViewed,
    showVideoPlay = false,
    onClick,
    ariaLabel,
}: StoryFeedCardProps) {
    const ringKey = normalizeAvatarRingColor(avatarRingColor);
    const uid = useId().replace(/:/g, '');

    return (
        <button
            type="button"
            onClick={onClick}
            className="relative flex-shrink-0 w-[100px] sm:w-[108px] aspect-[9/14] rounded-2xl overflow-hidden bg-gray-200 text-left active:scale-[0.97] transition-transform"
            aria-label={ariaLabel || `Ver historia de ${displayName}`}
        >
            {/* Imagen de fondo */}
            {coverUrl ? (
                <Image
                    src={coverUrl}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="108px"
                    unoptimized={coverUrl.includes('.mp4') || coverUrl.includes('blob:')}
                />
            ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-gray-300 to-gray-400" />
            )}

            {showVideoPlay && coverUrl && (
                <span className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <span className="w-11 h-11 rounded-full bg-black/45 flex items-center justify-center border border-white/60">
                        <Play className="w-5 h-5 text-white fill-white ml-0.5" />
                    </span>
                </span>
            )}

            {/* Borde dinámico (sólido o gradiente) */}
            <StoryBorder colorKey={ringKey} viewed={allViewed} uid={uid} />

            {/* Avatar */}
            <ProfileAvatarRingFrame
                variant={allViewed ? 'storyCardViewed' : 'storyCard'}
                colorKey={ringKey}
                className="absolute left-2 top-2 z-20 h-9 w-9 shadow-md"
            >
                {avatarUrl ? (
                    <Image src={avatarUrl} alt="" width={36} height={36} className="h-full w-full object-cover" />
                ) : (
                    <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-pink-400 to-purple-600 text-sm font-bold text-white">
                        {(displayName || 'U')[0].toUpperCase()}
                    </div>
                )}
                <span
                    className="absolute bottom-0 right-0 w-2.5 h-2.5 rounded-full border border-white bg-emerald-500"
                    aria-hidden
                    title="Activo"
                />
            </ProfileAvatarRingFrame>

            {/* Nombre */}
            <div className="absolute inset-x-0 bottom-0 z-10 pt-8 pb-2 px-2 bg-gradient-to-t from-black/75 via-black/35 to-transparent">
                <p className="text-[11px] sm:text-xs font-semibold text-white leading-tight line-clamp-2 drop-shadow-sm">
                    {displayName}
                </p>
            </div>
        </button>
    );
}
