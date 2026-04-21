'use client';

import { X } from 'lucide-react';

/** Mensaje estilo Facebook cuando el archivo del muro ya no existe (404, borrado en R2, etc.). */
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
                El contenido de esta publicación ha sido eliminado por el creador o se ha eliminado de la fuente donde se
                compartió.
            </p>
            <p className="max-w-md text-xs text-gray-500">No podemos mostrar este archivo.</p>
        </div>
    );
}
