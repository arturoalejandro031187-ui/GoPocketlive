import { Loader2 } from 'lucide-react';

/** Carga de segmento `/live/*`: mismo criterio que `app/loading.tsx` (sin esqueletos pesados). */
export default function LiveSegmentLoading() {
    return (
        <div
            className="flex min-h-screen flex-col items-center justify-center gap-3 bg-gradient-to-b from-pink-50 to-white px-4 text-gray-600"
            role="status"
            aria-live="polite"
            aria-busy="true"
        >
            <Loader2 className="h-10 w-10 shrink-0 animate-spin text-[#E91E63]" aria-hidden />
            <p className="text-sm font-medium">Cargando…</p>
        </div>
    );
}
