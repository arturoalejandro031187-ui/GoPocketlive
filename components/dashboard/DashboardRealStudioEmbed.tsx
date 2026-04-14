'use client';

import Link from 'next/link';
import { ExternalLink } from 'lucide-react';

function normalizePreviewEventType(raw: string): string {
    return raw.trim().replace(/-/g, '_').toLowerCase();
}

type Props = {
    /** Mismo valor que en DB / `event_type` de la sesión (acepta guiones, ej. venta-live). */
    eventType: string;
    title: string;
    className?: string;
};

/**
 * Incrusta el estudio web real (`/live/preview`) dentro del panel del dashboard,
 * para que la “muestra” sea la misma interfaz que al preparar o iniciar un live.
 */
export function DashboardRealStudioEmbed({ eventType, title, className = '' }: Props) {
    const et = normalizePreviewEventType(eventType);
    // Solo pasamos event_type y embedded. El título público de la sesión
    // se genera automáticamente desde el event_type en la página de preview.
    // El prop `title` es solo una etiqueta interna del dashboard.
    const src = `/live/preview?event_type=${encodeURIComponent(et)}&embedded=true`;

    return (
        <div className={`flex flex-1 flex-col min-h-0 min-w-0 bg-white ${className}`}>
            <div className="flex-shrink-0 flex items-center justify-end border-b border-gray-200 bg-gray-50/90 px-2 py-1">
                <Link
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-200/80"
                >
                    Pantalla completa
                    <ExternalLink className="h-3 w-3 opacity-70" aria-hidden />
                </Link>
            </div>
            <iframe title="Estudio GoPocket" src={src} className="min-h-0 flex-1 w-full border-0 bg-[#f0f2f5]" />
        </div>
    );
}
