import type { ReactNode } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';

export function LegalDocLayout({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <div className="min-h-screen bg-gray-50 text-gray-900">
            <header className="border-b border-gray-200 bg-white/90 backdrop-blur">
                <div className="mx-auto max-w-3xl px-4 py-4 flex items-center gap-4">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 text-sm font-medium text-red-600 hover:text-red-700"
                    >
                        <ArrowLeft className="w-4 h-4" /> Volver al inicio
                    </Link>
                </div>
            </header>
            <main className="mx-auto max-w-3xl px-4 py-10">
                <h1 className="text-3xl font-bold text-gray-900 mb-8">{title}</h1>
                <article className="prose prose-sm prose-gray max-w-none space-y-4 text-gray-700 leading-relaxed">
                    {children}
                </article>
            </main>
        </div>
    );
}
