import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { isProfileUuid, resolvePublicProfileBySlug } from '@/lib/social/resolveProfileSlug';
import PublicProfileClient from './PublicProfileClient';
import { buildPerfilOpenGraphMetadata } from '@/lib/og/perfilPostMetadata';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const POST_UUID_RE =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function generateMetadata(props: {
    params: Promise<{ userId: string }>;
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<Metadata> {
    const { userId } = await props.params;
    const sp = await props.searchParams;
    const raw = typeof sp?.post === 'string' ? sp.post : Array.isArray(sp?.post) ? sp.post[0] : '';
    const trimmed = (raw || '').trim();
    const postId = POST_UUID_RE.test(trimmed) ? trimmed.toLowerCase() : null;
    return buildPerfilOpenGraphMetadata({ profileSlug: userId, postId });
}

/**
 * Estándar único: URL canónica `/perfil/{uuid}`.
 * Nickname o slugs antiguos redirigen aquí (mismas reglas que el resolver).
 *
 * Perfil resuelto en servidor (misma lógica que /api/social/resolve-profile) para
 * primer paint correcto y menos carreras cliente/servidor.
 */
export default async function ProfilePage({ params }: { params: Promise<{ userId: string }> }) {
    const { userId } = await params;
    const raw = decodeURIComponent(userId || '').trim();
    if (!raw) notFound();

    if (!isProfileUuid(raw)) {
        const row = await resolvePublicProfileBySlug(raw);
        if (row?.id) redirect(`/perfil/${row.id}`);
        // Mismo criterio que UUID: el cliente puede reintentar con /api/social/resolve-profile
        // y evita 404 genérico si el resolver en servidor falló por datos/desfase.
        return <PublicProfileClient key={raw} initialProfile={null} />;
    }

    const row = await resolvePublicProfileBySlug(raw);
    // Si aún no hay fila en profiles (usuario nuevo, migración pendiente, etc.),
    // no devolver 404: el cliente puede crear fila con ensure-profile y cargar /api/profile.
    return <PublicProfileClient key={raw} initialProfile={row?.id ? row : null} />;
}
