'use client';

import Image from 'next/image';
import { Play } from 'lucide-react';

interface StoryRingProps {
    userId: string;
    avatarUrl: string | null;
    /** Vista previa de la historia más reciente (thumb WebP o imagen); si no hay, se usa el avatar */
    storyPreviewUrl?: string | null;
    /** Si la vista previa corresponde a vídeo (icono play) */
    previewIsVideo?: boolean;
    displayName: string;
    hasActive: boolean;   // Tiene historias activas no vistas
    allViewed: boolean;   // Todas las historias ya fueron vistas
    size?: 'sm' | 'md' | 'lg';
    showName?: boolean;
    onClick?: () => void;
}

const sizeMap = {
    sm: { outer: 'w-14 h-14', inner: 'w-12 h-12', border: 'p-0.5' },
    md: { outer: 'w-16 h-16', inner: 'w-14 h-14', border: 'p-0.5' },
    lg: { outer: 'w-20 h-20', inner: 'w-18 h-18', border: 'p-[3px]' },
};

export function StoryRing({
    userId,
    avatarUrl,
    storyPreviewUrl,
    previewIsVideo = false,
    displayName,
    hasActive,
    allViewed,
    size = 'md',
    showName = true,
    onClick,
}: StoryRingProps) {
    const s = sizeMap[size];
    const innerSrc = storyPreviewUrl?.trim() || avatarUrl;

    const ringStyle = hasActive
        ? allViewed
            ? 'bg-gray-300' // Vistas → gris
            : 'bg-gradient-to-tr from-yellow-400 via-pink-500 to-purple-600' // Sin ver → gradiente
        : 'bg-transparent'; // Sin historias → sin anillo

    return (
        <button
            onClick={onClick}
            disabled={!hasActive && !onClick}
            className={`flex flex-col items-center gap-1.5 cursor-pointer select-none group flex-shrink-0 ${!hasActive && !onClick ? 'opacity-60' : ''}`}
            aria-label={`Ver historia de ${displayName}`}
        >
            {/* Anillo exterior con gradiente */}
            <div className={`${s.outer} rounded-full ${ringStyle} ${s.border} transition-transform group-active:scale-95`}>
                {/* Separación blanca entre anillo y avatar */}
                <div className="w-full h-full rounded-full bg-white p-[2px]">
                    <div className={`${s.inner} rounded-full overflow-hidden relative bg-gray-100`}>
                        {innerSrc ? (
                            <>
                                <Image
                                    src={innerSrc}
                                    alt={displayName}
                                    fill
                                    sizes="80px"
                                    className="object-cover"
                                />
                                {previewIsVideo && storyPreviewUrl && (
                                    <span className="absolute bottom-0.5 right-0.5 w-5 h-5 rounded-full bg-black/55 flex items-center justify-center border border-white/80">
                                        <Play className="w-2.5 h-2.5 text-white fill-white" />
                                    </span>
                                )}
                            </>
                        ) : (
                            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-pink-400 to-purple-500">
                                <span className="text-white font-bold text-lg">
                                    {(displayName || 'U')[0].toUpperCase()}
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {showName && (
                <span className="text-[10px] font-semibold text-gray-600 max-w-[60px] truncate text-center leading-tight">
                    {displayName}
                </span>
            )}
        </button>
    );
}
