import { GoPocketLiveBrand } from '@/components/live/GoPocketLiveBrand';

/**
 * Splash mientras Next carga el segmento /live/[id] (evita el skeleton rosa de app/live/loading).
 */
export default function LiveStreamLoading() {
    return (
        <div className="flex min-h-[100dvh] w-full flex-col items-center justify-center bg-black gap-4">
            <div className="flex items-center gap-2">
                <GoPocketLiveBrand variant="splash" />
            </div>
            <div className="flex items-center gap-2 text-white/75">
                <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
                <p className="text-sm font-bold">Cargando...</p>
            </div>
        </div>
    );
}
