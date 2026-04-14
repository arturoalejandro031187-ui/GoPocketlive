/**
 * El shell (barra lateral) vive en app/(app-shell)/layout.tsx.
 * Aquí solo pasamos el contenido de las rutas /dashboard/*.
 */
export default function DashboardRoutesLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
