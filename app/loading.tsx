import { Loader2 } from 'lucide-react';

/**
 * Estado de carga global (App Router): antes había una maqueta tipo “marketplace”
 * con muchos rectángulos animados; sustituida por un indicador ligero para evitar
 * la sensación de “página vacía esqueleto” al entrar o navegar en live.gopocket.com.mx.
 */
export default function RootRouteLoading() {
    return (
        <div
            className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[#F0F2F5] px-4 text-gray-600"
            role="status"
            aria-live="polite"
            aria-busy="true"
        >
            <Loader2 className="h-10 w-10 shrink-0 animate-spin text-[#E91E63]" aria-hidden />
            <p className="text-sm font-medium">Cargando…</p>
        </div>
    );
}
