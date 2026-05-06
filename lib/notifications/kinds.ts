/**
 * Catálogo canónico de tipos de notificación.
 * Cada `kind` es estable y extensible sin migración de esquema.
 */

export type NotificationKind =
    | 'community_join_request'
    | 'social_follow'
    | 'social_post_like'
    | 'social_post_comment'
    | 'social_comment_like'
    | 'gift_received'
    | 'gifts_ready_withdraw'
    | 'live_started'
    | 'creator_content_published'
    | 'wallet_gocoins_success'
    | 'social_share'
    | 'social_mention'
    | 'ads_campaign_published'
    | 'ads_campaign_engagement'
    | 'ads_campaign_ended'
    | 'dm_new_message'
    | 'social_thread_activity'
    | 'gomart_listing_question'
    | 'gomart_listing_answer';

export type NotificationChannel = 'in_app' | 'email' | 'push';

interface KindConfig {
    label: string;
    defaultChannels: NotificationChannel[];
    emailSubject: (data: Record<string, any>) => string;
}

export const NOTIFICATION_KINDS: Record<NotificationKind, KindConfig> = {
    community_join_request: {
        label: 'Solicitud de ingreso a comunidad',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `Nueva solicitud: ${d.community_name || 'comunidad'}`,
    },
    social_follow: {
        label: 'Nuevo seguidor',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `¡${d.follower_name || 'Alguien'} comenzó a seguirte!`,
    },
    social_post_like: {
        label: 'Me gusta en post',
        defaultChannels: ['in_app'],
        emailSubject: () => 'A alguien le gustó tu publicación',
    },
    social_post_comment: {
        label: 'Comentario en tu publicación',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `${d.actor_name || 'Alguien'} comentó tu publicación`,
    },
    social_comment_like: {
        label: 'Me gusta en comentario',
        defaultChannels: ['in_app'],
        emailSubject: () => 'A alguien le gustó tu comentario',
    },
    gift_received: {
        label: 'Regalo recibido',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `¡${d.sender_name || 'Alguien'} te envió un regalo!`,
    },
    gifts_ready_withdraw: {
        label: 'Regalos listos para retirar',
        defaultChannels: ['in_app', 'email'],
        emailSubject: () => 'Tus regalos están listos para retirar',
    },
    live_started: {
        label: 'Transmisión en vivo',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `🔴 ${d.creator_name || 'Un creador'} está en vivo`,
    },
    creator_content_published: {
        label: 'Nuevo contenido',
        defaultChannels: ['in_app'],
        emailSubject: (d) => `${d.creator_name || 'Un creador'} publicó nuevo contenido`,
    },
    wallet_gocoins_success: {
        label: 'Compra de GoCoins',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `Compra confirmada: ${d.coins?.toLocaleString() || ''} GoCoins`,
    },
    social_share: {
        label: 'Compartieron tu contenido',
        defaultChannels: ['in_app'],
        emailSubject: () => 'Alguien compartió tu contenido',
    },
    social_mention: {
        label: 'Mención o etiqueta',
        defaultChannels: ['in_app'],
        emailSubject: (d) => `${d.sender_name || 'Alguien'} te mencionó`,
    },
    ads_campaign_published: {
        label: 'Campaña publicada',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `Tu campaña "${d.campaign_name || ''}" está activa`,
    },
    ads_campaign_engagement: {
        label: 'Actividad en campaña',
        defaultChannels: ['in_app'],
        emailSubject: () => 'Tu campaña recibió actividad',
    },
    ads_campaign_ended: {
        label: 'Campaña terminada',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `Tu campaña "${d.campaign_name || ''}" ha terminado`,
    },
    dm_new_message: {
        label: 'Nuevo mensaje',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `${d.sender_name || 'Alguien'} te envió un mensaje`,
    },
    social_thread_activity: {
        label: 'Actividad en hilo',
        defaultChannels: ['in_app', 'email'],
        emailSubject: (d) => `${d.actor_name || 'Alguien'} respondió a tu comentario`,
    },
    gomart_listing_question: {
        label: 'Pregunta en tu anuncio GoMart',
        defaultChannels: ['in_app'],
        emailSubject: () => 'Nueva pregunta en uno de tus anuncios',
    },
    gomart_listing_answer: {
        label: 'El vendedor respondió en GoMart',
        defaultChannels: ['in_app'],
        emailSubject: () => 'Respuesta a tu pregunta en GoMart',
    },
};
