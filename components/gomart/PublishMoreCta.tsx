import Link from 'next/link';
import { PlusCircle } from 'lucide-react';

export function PublishMoreCta({ className = '' }: { className?: string }) {
    return (
        <div
            className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border gom-accent-banner px-4 py-3 ${className}`}
        >
            <p className="text-sm font-semibold text-gray-800">¿Vendes aquí? Publica más artículos y llega a más compradores.</p>
            <Link
                href="/gomart/publicar"
                className="inline-flex shrink-0 items-center gap-2 rounded-full gom-accent-bg px-4 py-2 text-sm font-bold shadow-sm"
            >
                <PlusCircle className="h-4 w-4" />
                Publicar otro artículo
            </Link>
        </div>
    );
}
