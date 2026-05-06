/** Definición fija de retos 1–10 (puntos solo; reglas en `syncRewardsForUser`). */

export type RewardChallengeDef = {
    id: number;
    title: string;
    description: string;
    points: number;
    /** Tipo solo para UI / mantenimiento */
    kind: 'referrals' | 'posts_days' | 'videos' | 'comments' | 'posts_total' | 'followers';
};

export const REWARD_CHALLENGES: RewardChallengeDef[] = [
    {
        id: 1,
        title: '25 referidos',
        description:
            'Invita amigos con tu código. Cada referido cuenta cuando completa su perfil. Tras 25, el contador de referidos se reinicia para el siguiente bloque.',
        points: 250,
        kind: 'referrals',
    },
    {
        id: 2,
        title: '30 días con publicación',
        description: '30 días distintos con al menos un post público en tu muro personal (desde que participas).',
        points: 150,
        kind: 'posts_days',
    },
    {
        id: 3,
        title: '10 videos en tu muro',
        description: '10 publicaciones distintas en tu perfil con vídeo adjunto, públicas y en tu muro (no reenvíos).',
        points: 100,
        kind: 'videos',
    },
    {
        id: 4,
        title: '50 referidos (bloque)',
        description: 'Siguiente bloque de referidos válidos tras completar el de 25.',
        points: 500,
        kind: 'referrals',
    },
    {
        id: 5,
        title: '25 comentarios en otros',
        description: 'Comenta en publicaciones de otras personas o negocios (válidos y visibles).',
        points: 250,
        kind: 'comments',
    },
    {
        id: 6,
        title: '50 publicaciones',
        description:
            '50 posts públicos en tu muro desde que participas, sin contar dos veces el mismo post hacia otros retos de publicaciones (no solapa con el reto de días).',
        points: 250,
        kind: 'posts_total',
    },
    {
        id: 7,
        title: '100 referidos (bloque)',
        description: 'Tercer bloque de referidos tras 50.',
        points: 600,
        kind: 'referrals',
    },
    {
        id: 8,
        title: '50 seguidores',
        description: 'Alcanza 50 seguidores en tu cuenta personal.',
        points: 250,
        kind: 'followers',
    },
    {
        id: 9,
        title: '100 seguidores',
        description: 'Alcanza 100 seguidores en tu cuenta personal.',
        points: 500,
        kind: 'followers',
    },
    {
        id: 10,
        title: '250 referidos (bloque)',
        description: 'Cuarto bloque de referidos.',
        points: 750,
        kind: 'referrals',
    },
];

export const REFERRAL_TIERS = [
    { challengeId: 1, goal: 25 },
    { challengeId: 4, goal: 50 },
    { challengeId: 7, goal: 100 },
    { challengeId: 10, goal: 250 },
] as const;

export function challengeDef(id: number): RewardChallengeDef | undefined {
    return REWARD_CHALLENGES.find((c) => c.id === id);
}
