import dynamic from 'next/dynamic';
import { BusinessProfileProvider } from '@/components/business/BusinessProfileContext';
import { BusinessActingModeRedirect } from '@/components/business/BusinessActingModeRedirect';

const AppShell = dynamic(() => import('@/components/layout/AppShell'), {
    ssr: true,
    loading: () => (
        <div className="min-h-screen bg-[#F0F2F5]" role="status" aria-label="Cargando aplicación" />
    ),
});

export default function AppShellGroupLayout({ children }: { children: React.ReactNode }) {
    return (
        <BusinessProfileProvider>
            <BusinessActingModeRedirect />
            <AppShell>{children}</AppShell>
        </BusinessProfileProvider>
    );
}
