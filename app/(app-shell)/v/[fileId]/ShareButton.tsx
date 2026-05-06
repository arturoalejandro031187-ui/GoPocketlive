'use client';

import { Share2 } from 'lucide-react';
import { toast } from 'sonner';

export function ShareButton({ url, title }: { url: string; title: string }) {
    const handleShare = async () => {
        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: 'GoPocket Live',
                    text: `Mira este vídeo: ${title}`,
                    url,
                });
            } catch (err) {
                // user canceled or error
            }
        } else {
            try {
                await navigator.clipboard.writeText(url);
                toast.success('Enlace copiado al portapapeles');
            } catch {
                toast.error('No se pudo copiar el enlace');
            }
        }
    };

    return (
        <button
            onClick={handleShare}
            className="inline-flex items-center gap-2 rounded-xl bg-[#E91E63]/20 px-5 py-2.5 text-sm font-bold text-[#E91E63] hover:bg-[#E91E63]/30 transition-colors"
        >
            <Share2 className="w-4 h-4" />
            Compartir
        </button>
    );
}
