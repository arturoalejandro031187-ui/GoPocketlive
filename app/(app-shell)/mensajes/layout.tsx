import { Suspense } from 'react';
import { MensajesShell } from '@/components/dm/MensajesShell';

function MensajesFallback() {
    return (
        <div className="min-h-[50vh] flex items-center justify-center text-gray-500 text-sm bg-[#F0F2F5]">
            Cargando mensajes…
        </div>
    );
}

export default function MensajesLayout({ children }: { children: React.ReactNode }) {
    return (
        <Suspense fallback={<MensajesFallback />}>
            <MensajesShell>{children}</MensajesShell>
        </Suspense>
    );
}
