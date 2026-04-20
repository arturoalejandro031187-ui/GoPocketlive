'use client';

import { useRouter } from 'next/navigation';
import { useMaybeRoomContext } from '@livekit/components-react';
import { LogOut } from 'lucide-react';

type Tone = 'dark' | 'light';

export interface ViewerLeaveLiveButtonProps {
    tone?: Tone;
    className?: string;
    /** Solo icono (cabeceras muy estrechas / embed) */
    compact?: boolean;
    /** Si hay usuario logueado, Salir lleva a `/perfil/{id}`; si no, a `/live`. */
    profileUserId?: string | null;
}

/** Espectadores: desconectar LiveKit si hay sala y navegar fuera del live. */
export function ViewerLeaveLiveButton({
    tone = 'dark',
    className = '',
    compact,
    profileUserId,
}: ViewerLeaveLiveButtonProps) {
    const router = useRouter();
    const room = useMaybeRoomContext();

    const handleLeave = async () => {
        try {
            if (room && typeof (room as { disconnect?: () => Promise<void> }).disconnect === 'function') {
                await (room as { disconnect: () => Promise<void> }).disconnect();
            }
        } catch {
            /* ignore */
        }
        const dest =
            profileUserId != null && profileUserId !== ''
                ? `/perfil/${encodeURIComponent(profileUserId)}`
                : '/live';
        router.push(dest);
    };

    const base =
        tone === 'light'
            ? 'border border-gray-300 bg-white text-gray-900 hover:bg-gray-50'
            : 'border border-white/20 bg-white/10 text-white hover:bg-white/20';

    return (
        <button
            type="button"
            onClick={() => void handleLeave()}
            className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold transition-colors active:scale-[0.98] ${base} ${className}`}
            title="Salir del live"
        >
            <LogOut className={compact ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
            {!compact && <span>Salir</span>}
        </button>
    );
}
