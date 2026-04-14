'use client';

import { Shield } from 'lucide-react';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import { ADMIN_PLATFORM_NAV } from '@/components/admin/adminNavConfig';
import Link from 'next/link';

export default function AdminDashboardHomePage() {
    return (
        <div className="p-6 max-w-2xl space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <Shield className="w-7 h-7 text-purple-600" />
                    Panel de administración
                </h1>
                <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                    Herramientas de plataforma GoPocket Live. Usa el menú desplegable para ir a cada sección. La
                    administración de una comunidad concreta sigue estando en la propia comunidad:{' '}
                    <span className="font-medium text-gray-800">Comunidad → Administrar</span>.
                </p>
            </div>

            <AdminCollapsibleMenu defaultOpen className="shadow-sm" buttonClassName="py-3 px-4" />

            <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
                <p className="text-[10px] font-extrabold uppercase tracking-widest text-gray-400 mb-3">Accesos directos</p>
                <div className="flex flex-wrap gap-2">
                    {ADMIN_PLATFORM_NAV.map(({ href, label }) => (
                        <Link
                            key={href}
                            href={href}
                            className="inline-flex items-center rounded-lg border border-gray-200 bg-gray-50 px-3 py-1.5 text-xs font-semibold text-gray-700 hover:bg-purple-50 hover:border-purple-200 hover:text-purple-900 transition-colors"
                        >
                            {label}
                        </Link>
                    ))}
                </div>
            </div>
        </div>
    );
}
