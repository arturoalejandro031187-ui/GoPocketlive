'use client';

import { X } from 'lucide-react';

/** Cuando la imagen/vídeo no cargó desde la URL (404, red, enlace incorrecto). No implica que el autor lo haya borrado. */
export function PostFeedMediaUnavailable({ className = '' }: { className?: string }) {
    return (
        <div
            className={`flex min-h-[200px] w-full flex-col items-center justify-center gap-2 bg-gray-50 px-4 py-10 text-center ${className}`}
            role="alert"
        >
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-200 text-gray-500">
                <X className="h-5 w-5" aria-hidden />
            </div>
            <p className="max-w-md text-sm font-semibold text-gray-700">
                No pudimos cargar este archivo desde el almacén.
            </p>
            <p className="max-w-md text-xs text-gray-500">
                Suele ser un fallo de red, un enlace caducado o que el archivo ya no está en esa ubicación. Si acabas de
                subirlo y otros sí lo ven, actualiza la página o comprueba tu conexión.
            </p>
        </div>
    );
}
