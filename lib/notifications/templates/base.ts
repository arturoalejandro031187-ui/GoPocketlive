/**
 * Plantilla HTML base para emails de GoPocket Live.
 * Una sola plantilla con variables dinámicas que cubre los 6 tipos de email.
 */

const APP_URL = process.env.NEXT_PUBLIC_APP_URL || 'https://live.gopocket.com.mx';

type BannerColor = 'teal' | 'gold' | 'red' | 'purple' | 'blue';

const BANNER_COLORS: Record<BannerColor, { bg: string; text: string }> = {
    teal:   { bg: 'background: linear-gradient(135deg, #0d9488, #14b8a6);', text: '#ffffff' },
    gold:   { bg: 'background: linear-gradient(135deg, #d4a017, #f59e0b);', text: '#ffffff' },
    red:    { bg: 'background: linear-gradient(135deg, #dc2626, #ef4444);', text: '#ffffff' },
    purple: { bg: 'background: linear-gradient(135deg, #7c3aed, #8b5cf6);', text: '#ffffff' },
    blue:   { bg: 'background: linear-gradient(135deg, #2563eb, #3b82f6);', text: '#ffffff' },
};

interface EmailTemplateParams {
    /** Banner headline */
    bannerTitle: string;
    /** Banner color theme */
    bannerColor: BannerColor;
    /** Main title in body */
    titulo: string;
    /** Body text */
    cuerpo: string;
    /** Primary CTA button text */
    botonTexto: string;
    /** Primary CTA button URL (relative or absolute) */
    botonUrl: string;
    /** Secondary button text (optional) */
    botonSecundarioTexto?: string;
    /** Secondary button URL (optional) */
    botonSecundarioUrl?: string;
    /** Detail card HTML (optional — for receipts, stats, etc.) */
    detalleCard?: string;
    /** Small avatar URL (optional) */
    avatarUrl?: string;
    /** Sender/actor name (optional) */
    actorName?: string;
}

function resolveUrl(path: string): string {
    if (path.startsWith('http')) return path;
    return `${APP_URL}${path.startsWith('/') ? '' : '/'}${path}`;
}

function escapeHtml(str: string): string {
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

export function buildEmailHtml(params: EmailTemplateParams): string {
    const banner = BANNER_COLORS[params.bannerColor] || BANNER_COLORS.teal;
    const primaryUrl = resolveUrl(params.botonUrl);
    const secondaryUrl = params.botonSecundarioUrl ? resolveUrl(params.botonSecundarioUrl) : '';

    const avatarBlock = params.avatarUrl
        ? `<div style="width:48px;height:48px;border-radius:50%;overflow:hidden;border:2px solid #e5e7eb;display:inline-block;background-color:#f3f4f6;vertical-align:middle;">
             <img src="${escapeHtml(params.avatarUrl)}" alt="" width="48" style="width:48px;display:block;object-fit:cover;height:48px;" />
           </div>`
        : '';

    const actorBlock = params.actorName
        ? `<p style="margin:0 0 4px;font-size:14px;font-weight:700;color:#1a1a2e;">${escapeHtml(params.actorName)}</p>`
        : '';

    const detailBlock = params.detalleCard
        ? `<div style="background:#f8fafc;border:1px solid #e5e7eb;border-radius:12px;padding:16px;margin:20px 0;">${params.detalleCard}</div>`
        : '';

    const secondaryButton = params.botonSecundarioTexto
        ? `<a href="${escapeHtml(secondaryUrl)}" style="display:inline-block;padding:12px 28px;border:2px solid #0d9488;color:#0d9488;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;margin-top:8px;">
            ${escapeHtml(params.botonSecundarioTexto)}
           </a>`
        : '';

    return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>${escapeHtml(params.titulo)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif;">

<!-- Wrapper -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f3f4f6;">
<tr><td align="center" style="padding:32px 16px;">

<!-- Card -->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.08);">

<!-- Header Navy -->
<tr>
<td style="background:#1a1a2e;padding:16px 24px;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
        <td>
            <span style="color:#ffffff;font-size:18px;font-weight:800;letter-spacing:-0.3px;">GoPocket</span>
            <span style="color:#ef4444;font-size:18px;font-weight:800;"> Live</span>
            <span style="display:inline-block;width:6px;height:6px;background:#ef4444;border-radius:50%;margin-left:4px;vertical-align:middle;"></span>
        </td>
    </tr>
    </table>
</td>
</tr>

<!-- Banner -->
<tr>
<td style="${banner.bg}padding:20px 24px;">
    <p style="margin:0;color:${banner.text};font-size:16px;font-weight:800;">${escapeHtml(params.bannerTitle)}</p>
</td>
</tr>

<!-- Body -->
<tr>
<td style="padding:28px 24px 12px;">

    <!-- Avatar + Actor -->
    ${(avatarBlock || actorBlock) ? `
    <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:16px;">
    <tr>
        ${avatarBlock ? `<td style="vertical-align:top;padding-right:12px;">${avatarBlock}</td>` : ''}
        <td style="vertical-align:middle;">
            ${actorBlock}
        </td>
    </tr>
    </table>
    ` : ''}

    <!-- Title -->
    <h1 style="margin:0 0 8px;font-size:20px;font-weight:800;color:#1a1a2e;line-height:1.3;">
        ${escapeHtml(params.titulo)}
    </h1>

    <!-- Body text -->
    <p style="margin:0 0 20px;font-size:15px;color:#4b5563;line-height:1.6;">
        ${escapeHtml(params.cuerpo)}
    </p>

    <!-- Detail Card -->
    ${detailBlock}

    <!-- Primary CTA -->
    <div style="text-align:center;padding:8px 0 4px;">
        <a href="${escapeHtml(primaryUrl)}" style="display:inline-block;padding:14px 32px;background:#0d9488;color:#ffffff;font-size:14px;font-weight:700;text-decoration:none;border-radius:10px;">
            ${escapeHtml(params.botonTexto)}
        </a>
    </div>

    <!-- Secondary CTA -->
    ${secondaryButton ? `<div style="text-align:center;padding:4px 0 0;">${secondaryButton}</div>` : ''}

    <!-- Direct link -->
    <p style="text-align:center;margin:16px 0 0;font-size:12px;">
        <a href="${escapeHtml(primaryUrl)}" style="color:#0d9488;text-decoration:underline;">${escapeHtml(primaryUrl.replace('https://', ''))}</a>
    </p>

</td>
</tr>

<!-- Footer -->
<tr>
<td style="background:#f9fafb;padding:20px 24px;border-top:1px solid #e5e7eb;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
    <tr>
    <td style="text-align:center;">
        <p style="margin:0 0 8px;font-size:13px;font-weight:700;color:#6b7280;">GoPocket Live</p>
        <p style="margin:0 0 12px;font-size:12px;color:#9ca3af;">
            <a href="${APP_URL}/ayuda" style="color:#9ca3af;text-decoration:none;">Centro de ayuda</a>
            &nbsp;·&nbsp;
            <a href="${APP_URL}/terminos-y-condiciones" style="color:#9ca3af;text-decoration:none;">Términos</a>
            &nbsp;·&nbsp;
            <a href="${APP_URL}/politica-privacidad" style="color:#9ca3af;text-decoration:none;">Privacidad</a>
            &nbsp;·&nbsp;
            <a href="${APP_URL}/dashboard/notificaciones" style="color:#0d9488;text-decoration:underline;font-weight:600;">Gestionar notificaciones</a>
        </p>
        <p style="margin:0;font-size:11px;color:#d1d5db;">© ${new Date().getFullYear()} GoPocket Live · gopocket.com.mx</p>
    </td>
    </tr>
    </table>
</td>
</tr>

</table>
<!-- /Card -->

</td></tr>
</table>
<!-- /Wrapper -->

</body>
</html>`;
}

// ── Pre-built email builders per category ──────────────────────────────

export function buildFollowEmail(data: { follower_name: string; follower_avatar?: string; profile_url: string }) {
    return buildEmailHtml({
        bannerTitle: '¡Nuevo seguidor!',
        bannerColor: 'teal',
        titulo: '¡Tienes un nuevo seguidor!',
        cuerpo: `${data.follower_name} comenzó a seguirte en GoPocket Live. Descubre su perfil y conéctate.`,
        botonTexto: 'Ver perfil',
        botonUrl: data.profile_url,
        avatarUrl: data.follower_avatar,
        actorName: data.follower_name,
    });
}

export function buildGiftEmail(data: { sender_name: string; sender_avatar?: string; amount: number; context: string; detail_url: string }) {
    return buildEmailHtml({
        bannerTitle: '¡Recibiste un regalo!',
        bannerColor: 'gold',
        titulo: `¡${data.sender_name} te envió un regalo!`,
        cuerpo: `${data.sender_name} te envió ${data.amount.toLocaleString()} GoCoins durante ${data.context}.`,
        botonTexto: 'Ver detalle del regalo',
        botonUrl: data.detail_url,
        botonSecundarioTexto: 'Ir a Monedero',
        botonSecundarioUrl: '/dashboard/monedero',
        avatarUrl: data.sender_avatar,
        actorName: data.sender_name,
        detalleCard: `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
                <td style="font-size:13px;color:#6b7280;padding:4px 0;">🪙 <strong style="color:#1a1a2e;">${data.amount.toLocaleString()} GoCoins</strong></td>
            </tr>
            <tr>
                <td style="font-size:13px;color:#6b7280;padding:4px 0;">📍 ${escapeHtml(data.context)}</td>
            </tr>
            </table>
        `,
    });
}

export function buildGoCoinsReceiptEmail(data: { coins: number; amount_mxn: number; reference: string; date: string }) {
    return buildEmailHtml({
        bannerTitle: 'Compra confirmada ✓',
        bannerColor: 'teal',
        titulo: `${data.coins.toLocaleString()} GoCoins`,
        cuerpo: 'Tu compra se procesó correctamente. Conserva este correo como comprobante.',
        botonTexto: 'Ver mi saldo en Monedero',
        botonUrl: '/dashboard/pagos',
        botonSecundarioTexto: 'Ver historial',
        botonSecundarioUrl: '/dashboard/monedero',
        detalleCard: `
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr><td style="font-size:13px;color:#6b7280;padding:6px 0;border-bottom:1px solid #e5e7eb;">Paquete</td><td style="font-size:13px;font-weight:700;color:#1a1a2e;padding:6px 0;border-bottom:1px solid #e5e7eb;text-align:right;">${data.coins.toLocaleString()} GoCoins</td></tr>
            <tr><td style="font-size:13px;color:#6b7280;padding:6px 0;border-bottom:1px solid #e5e7eb;">Monto</td><td style="font-size:13px;font-weight:700;color:#1a1a2e;padding:6px 0;border-bottom:1px solid #e5e7eb;text-align:right;">$${data.amount_mxn.toLocaleString('es-MX', { minimumFractionDigits: 2 })} MXN</td></tr>
            <tr><td style="font-size:13px;color:#6b7280;padding:6px 0;border-bottom:1px solid #e5e7eb;">Método</td><td style="font-size:13px;font-weight:700;color:#1a1a2e;padding:6px 0;border-bottom:1px solid #e5e7eb;text-align:right;">PocketCash</td></tr>
            <tr><td style="font-size:13px;color:#6b7280;padding:6px 0;border-bottom:1px solid #e5e7eb;">Referencia</td><td style="font-size:13px;font-weight:700;color:#1a1a2e;padding:6px 0;border-bottom:1px solid #e5e7eb;text-align:right;">${escapeHtml(data.reference)}</td></tr>
            <tr><td style="font-size:13px;color:#6b7280;padding:6px 0;">Fecha</td><td style="font-size:13px;font-weight:700;color:#1a1a2e;padding:6px 0;text-align:right;">${escapeHtml(data.date)}</td></tr>
            </table>
        `,
    });
}

export function buildLiveStartedEmail(data: { creator_name: string; creator_avatar?: string; session_title: string; live_url: string }) {
    return buildEmailHtml({
        bannerTitle: '🔴 EN VIVO AHORA',
        bannerColor: 'red',
        titulo: `${data.creator_name} está en vivo`,
        cuerpo: `Acaba de iniciar una transmisión: "${data.session_title}". No te lo pierdas.`,
        botonTexto: 'Ver transmisión en vivo →',
        botonUrl: data.live_url,
        avatarUrl: data.creator_avatar,
        actorName: data.creator_name,
    });
}

export function buildAdsCampaignEmail(data: { campaign_name: string; status: 'active' | 'ended'; campaign_url: string }) {
    const isActive = data.status === 'active';
    return buildEmailHtml({
        bannerTitle: isActive ? 'Campaña Publicitaria Activa' : 'Campaña Finalizada',
        bannerColor: isActive ? 'purple' : 'teal',
        titulo: isActive ? `Tu campaña "${data.campaign_name}" está activa ✅` : `Tu campaña "${data.campaign_name}" ha terminado`,
        cuerpo: isActive
            ? 'Tu anuncio ha sido aprobado y está siendo mostrado a tu audiencia objetivo.'
            : 'Tu campaña ha finalizado. Revisa los resultados y estadísticas.',
        botonTexto: isActive ? 'Ver campaña completa' : 'Ver resultados',
        botonUrl: data.campaign_url || '/dashboard/publicidad',
    });
}

export function buildDMEmail(data: { sender_name: string; sender_avatar?: string; message_preview: string; conversation_url: string }) {
    const truncated = data.message_preview.length > 120
        ? data.message_preview.substring(0, 120) + '...'
        : data.message_preview;

    return buildEmailHtml({
        bannerTitle: 'Nuevo mensaje',
        bannerColor: 'blue',
        titulo: `${data.sender_name} te envió un mensaje`,
        cuerpo: '',
        botonTexto: 'Responder mensaje →',
        botonUrl: data.conversation_url,
        botonSecundarioTexto: 'Ver conversación completa',
        botonSecundarioUrl: data.conversation_url,
        avatarUrl: data.sender_avatar,
        actorName: data.sender_name,
        detalleCard: `
            <div style="border-left:3px solid #3b82f6;padding:12px 16px;background:#eff6ff;border-radius:0 8px 8px 0;">
                <p style="margin:0;font-size:14px;color:#374151;line-height:1.5;">"${escapeHtml(truncated)}"</p>
            </div>
        `,
    });
}

export function buildCommentEmail(data: { actor_name: string; actor_avatar?: string; comment_snippet: string; post_url: string }) {
    const truncated = data.comment_snippet.length > 120
        ? data.comment_snippet.substring(0, 120) + '...'
        : data.comment_snippet;

    return buildEmailHtml({
        bannerTitle: '💬 Nuevo comentario',
        bannerColor: 'teal',
        titulo: `${data.actor_name} comentó tu publicación`,
        cuerpo: '',
        botonTexto: 'Ver publicación →',
        botonUrl: data.post_url,
        avatarUrl: data.actor_avatar,
        actorName: data.actor_name,
        detalleCard: `
            <div style="border-left:3px solid #14b8a6;padding:12px 16px;background:#f0fdfa;border-radius:0 8px 8px 0;">
                <p style="margin:0;font-size:14px;color:#374151;line-height:1.5;font-style:italic;">"${escapeHtml(truncated)}"</p>
            </div>
        `,
    });
}

export function buildCommentReplyEmail(data: { actor_name: string; actor_avatar?: string; comment_snippet: string; post_url: string }) {
    const truncated = data.comment_snippet.length > 120
        ? data.comment_snippet.substring(0, 120) + '...'
        : data.comment_snippet;

    return buildEmailHtml({
        bannerTitle: '💬 Respuesta a tu comentario',
        bannerColor: 'teal',
        titulo: `${data.actor_name} respondió a tu comentario`,
        cuerpo: '',
        botonTexto: 'Ver conversación →',
        botonUrl: data.post_url,
        avatarUrl: data.actor_avatar,
        actorName: data.actor_name,
        detalleCard: `
            <div style="border-left:3px solid #14b8a6;padding:12px 16px;background:#f0fdfa;border-radius:0 8px 8px 0;">
                <p style="margin:0;font-size:14px;color:#374151;line-height:1.5;font-style:italic;">"${escapeHtml(truncated)}"</p>
            </div>
        `,
    });
}

