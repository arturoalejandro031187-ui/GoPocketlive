'use client';

import { BusinessNotificationsPanel } from '@/components/business/BusinessNotificationsPanel';

export default function BusinessNotificationsPage() {
    return (
        <div className="max-w-3xl mx-auto p-4 md:p-8 space-y-8">
            <header className="space-y-2">
                <h1 className="text-3xl font-black text-gray-900 uppercase tracking-tighter">
                    Centro de Notificaciones
                </h1>
                <p className="text-gray-500 text-sm">
                    Gestiona todas las interacciones de tus perfiles de empresa en un solo lugar.
                </p>
            </header>

            <BusinessNotificationsPanel />
        </div>
    );
}
