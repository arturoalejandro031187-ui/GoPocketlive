import AppShell from '@/components/layout/AppShell';
import { BusinessProfileProvider } from '@/components/business/BusinessProfileContext';
import { BusinessActingModeRedirect } from '@/components/business/BusinessActingModeRedirect';

export default function AppShellGroupLayout({ children }: { children: React.ReactNode }) {
    return (
        <BusinessProfileProvider>
            <BusinessActingModeRedirect />
            <AppShell>{children}</AppShell>
        </BusinessProfileProvider>
    );
}
