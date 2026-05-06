'use client';

import { AlertTriangle } from 'lucide-react';

/** MP4 HEVC / códec no admitido por el navegador (p. ej. Chrome en PC con vídeo “eficiente” de iPhone). */
export function PostFeedVideoDecodeError({ className = '' }: { className?: string }) {
    return (
        <div
            className={`flex min-h-[200px] w-full flex-col items-center justify-center gap-2 bg-amber-50/90 px-4 py-10 text-center ${className}`}
            role="alert"
        >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-amber-100 text-amber-700">
                <AlertTriangle className="h-5 w-5" aria-hidden />
            </div>
            <p className="max-w-md text-sm font-semibold text-gray-800">
                Este vídeo no se puede reproducir en este navegador
            </p>
            <p className="max-w-md text-xs leading-relaxed text-gray-600">
                El formato del video no es compatible con tu navegador. Si el creador lo grabó con un iPhone,
                puede exportarlo como <strong className="font-semibold">MP4 H.264</strong> para que se vea en todos los dispositivos.
            </p>
        </div>
    );
}
