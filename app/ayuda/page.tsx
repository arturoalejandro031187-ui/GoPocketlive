import type { Metadata } from 'next';
import Link from 'next/link';
import { AyudaCenterContent } from '@/components/AyudaCenterContent';

export const metadata: Metadata = {
    title: 'Centro de Ayuda | GoPocket Live',
    description: 'Preguntas frecuentes y contacto — GoPocket Live',
};

export default function AyudaPublicPage() {
    return (
        <div className="min-h-screen bg-gray-50">
            <header className="border-b border-gray-200 bg-white px-4 py-4">
                <div className="mx-auto max-w-4xl flex flex-wrap items-center justify-between gap-3">
                    <Link href="/" className="text-sm font-semibold text-red-600 hover:text-red-700">
                        ← Inicio
                    </Link>
                    <div className="flex gap-3 text-sm">
                        <Link href="/login" className="text-gray-600 hover:text-gray-900">
                            Iniciar sesión
                        </Link>
                        <Link href="/dashboard" className="text-gray-600 hover:text-gray-900">
                            Mi panel
                        </Link>
                    </div>
                </div>
            </header>
            <div className="mx-auto max-w-4xl px-4 py-8">
                <AyudaCenterContent />
            </div>
        </div>
    );
}
