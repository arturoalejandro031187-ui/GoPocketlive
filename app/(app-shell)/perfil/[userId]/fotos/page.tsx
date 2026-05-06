import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { isProfileUuid, resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';
import PerfilFotosClient from './PerfilFotosClient';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

export async function generateMetadata(props: { params: Promise<{ userId: string }> }): Promise<Metadata> {
    const { userId } = await props.params;
    const raw = decodeURIComponent(userId || '').trim();
    const row = await resolvePublicProfileBySlug(raw);
    const name = row && typeof row === 'object' && 'full_name' in row ? String((row as { full_name?: string }).full_name || '') : '';
    return {
        title: name ? `Fotos — ${name} | GoPocket Live` : 'Fotos | GoPocket Live',
    };
}

export default async function PerfilFotosPage({ params }: { params: Promise<{ userId: string }> }) {
    const { userId } = await params;
    const raw = decodeURIComponent(userId || '').trim();
    if (!raw) notFound();

    if (!isProfileUuid(raw)) {
        const row = await resolvePublicProfileBySlug(raw);
        if (row?.id) redirect(`/perfil/${row.id}/fotos`);
        redirect('/');
    }

    const row = await resolvePublicProfileBySlug(raw);
    if (!row?.id) redirect('/');

    return <PerfilFotosClient wallUserId={row.id} initialProfile={row as Record<string, unknown>} />;
}
