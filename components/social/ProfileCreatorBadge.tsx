'use client';

import { useId } from 'react';

/** Perfil público (resolve-profile) o fila cruda con timestamp de insignia creador. */
export function hasContentCreatorBadge(profile: Record<string, unknown> | null | undefined): boolean {
    if (!profile) return false;
    if (profile.content_creator_badge === true) return true;
    const at = profile.content_creator_badge_at;
    return typeof at === 'string' && at.trim() !== '';
}

type IconProps = {
    className?: string;
    title?: string;
    size?: 'sm' | 'md';
};

/**
 * Insignia de Creador: Estrella dorada profesional.
 */
export function ContentCreatorBadgeIcon({
    className = '',
    title = 'Creador de contenido verificado',
    size = 'sm',
}: IconProps) {
    const uid = useId().replace(/:/g, '');
    const gradId = `${uid}-gold-star`;
    const px = size === 'md' ? 16 : 14;

    return (
        <span className={`inline-flex shrink-0 ${className} items-center`} title={title}>
            <svg
                width={px}
                height={px}
                viewBox="0 0 24 24"
                className="drop-shadow-sm"
                aria-hidden
            >
                <defs>
                    <linearGradient id={gradId} x1="0%" y1="0%" x2="0%" y2="100%">
                        <stop offset="0%" stopColor="#FFD700" /> {/* Gold */}
                        <stop offset="50%" stopColor="#FFB700" />
                        <stop offset="100%" stopColor="#FFA500" /> {/* Orange/Gold */}
                    </linearGradient>
                </defs>
                {/* Estrella profesional con bordes suavizados */}
                <path
                    d="M12 2L15.09 8.26L22 9.27L17 14.14L18.18 21.02L12 17.77L5.82 21.02L7 14.14L2 9.27L8.91 8.26L12 2Z"
                    fill={`url(#${gradId})`}
                    stroke="#D4AF37"
                    strokeWidth="0.5"
                    strokeLinejoin="round"
                />
            </svg>
        </span>
    );
}
