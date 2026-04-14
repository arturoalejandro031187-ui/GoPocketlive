import type { ReactNode } from 'react';
import type { AvatarRingColorKey } from '@/lib/social/profileRingColor';
import { getAvatarRingOuterStyle } from '@/lib/social/profileRingColor';

/**
 * Anillo por capas (padding + fondos). Soporta colores sólidos y bicromos (gradiente).
 */
export type AvatarRingVariant =
    | 'profile'
    | 'small'
    | 'storyCard'
    | 'storyCardViewed'
    | 'storyViewer'
    | 'composerPlaceholder';

const PRESETS: Record<
    AvatarRingVariant,
    { outerPx: number; midWhitePx: number; singleLayer: boolean; innerClipClass: string }
> = {
    profile: { outerPx: 2, midWhitePx: 2, singleLayer: false, innerClipClass: 'bg-gray-200' },
    small: { outerPx: 1, midWhitePx: 1, singleLayer: false, innerClipClass: 'bg-gray-200' },
    storyCard: { outerPx: 2, midWhitePx: 2, singleLayer: false, innerClipClass: 'bg-white' },
    storyCardViewed: { outerPx: 2, midWhitePx: 2, singleLayer: false, innerClipClass: 'bg-white' },
    storyViewer: { outerPx: 2, midWhitePx: 0, singleLayer: true, innerClipClass: 'bg-gray-400' },
    composerPlaceholder: { outerPx: 1, midWhitePx: 0, singleLayer: true, innerClipClass: 'bg-gray-100' },
};

type Props = {
    variant: AvatarRingVariant;
    colorKey?: AvatarRingColorKey;
    className?: string;
    children: ReactNode;
};

function outerStyleKind(variant: AvatarRingVariant): Parameters<typeof getAvatarRingOuterStyle>[0] {
    if (variant === 'storyCardViewed') return 'storyCardViewed';
    if (variant === 'storyViewer') return 'storyViewer';
    if (variant === 'composerPlaceholder') return 'composerPlaceholder';
    return 'default';
}

export function ProfileAvatarRingFrame({ variant, colorKey = 'blue', className = '', children }: Props) {
    const p = PRESETS[variant];
    const bg = getAvatarRingOuterStyle(outerStyleKind(variant), colorKey);

    if (p.singleLayer) {
        return (
            <div
                className={`flex items-center justify-center rounded-full box-border ${className}`}
                style={{ ...bg, padding: p.outerPx }}
            >
                <div
                    className={`relative flex min-h-0 min-w-0 h-full w-full items-center justify-center overflow-hidden rounded-full ${p.innerClipClass}`}
                >
                    {children}
                </div>
            </div>
        );
    }

    return (
        <div
            className={`flex items-center justify-center rounded-full box-border ${className}`}
            style={{ ...bg, padding: p.outerPx }}
        >
            <div
                className="flex min-h-0 min-w-0 h-full w-full items-center justify-center rounded-full bg-white"
                style={{ padding: p.midWhitePx }}
            >
                <div
                    className={`relative flex min-h-0 min-w-0 h-full w-full items-center justify-center overflow-hidden rounded-full ${p.innerClipClass}`}
                >
                    {children}
                </div>
            </div>
        </div>
    );
}
