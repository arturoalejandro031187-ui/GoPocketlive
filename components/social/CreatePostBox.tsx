'use client';

import { useState, useRef, useEffect } from 'react';
import { Image as ImageIcon, X, Loader2, Globe, Users, Smile, AtSign, Video, ChevronDown } from 'lucide-react';
import { useOfferMediaSourceSheet } from '@/lib/hooks/useOfferMediaSourceSheet';
import { MediaSourceSheet } from '@/components/media/MediaSourceSheet';
import { ContentCreatorBadgeIcon } from '@/components/social/ProfileCreatorBadge';
import Link from 'next/link';
import { useMentionAutocomplete, MentionDropdown } from './MentionAutocomplete';
import { normalizeAvatarRingColor } from '@/lib/social/profileRingColor';
import { ProfileAvatarRingFrame } from '@/components/social/ProfileAvatarRingFrame';
import { isPostVideoFile, POST_MEDIA_FILE_ACCEPT, validatePostAttachmentFile } from '@/lib/social/postAttachmentMedia';
import { useActiveProfile } from '@/hooks/useBusinessProfile';
import { supabase } from '@/lib/supabase/client';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { extractFirstUnfurlUrl } from '@/lib/link-preview/extractFirstUnfurlUrl';
import { LinkPreviewCard } from '@/components/social/LinkPreviewCard';
import { PremiumEmojiPicker } from '@/components/social/PremiumEmojiPicker';
import { FormattedText } from './FormattedText';

/** Archivo subido o sticker premium (URL pública); no mezclar `file` en stickers. */
type ComposerPostImage = { kind: 'file'; file: File; preview: string } | { kind: 'sticker'; preview: string };

interface Props {
    token: string;
    userId: string;
    displayName: string;
    avatarUrl?: string | null;
    /** Si se omite, borde gris discreto; si viene (p. ej. desde el perfil), anillo de color guardado */
    avatarRingColor?: string | null;
    onPost: (post: any) => void;
    /** true = composer en muro de perfil (muestra selector de audiencia vía `post_audience`). */
    profileWallOnly?: boolean;
    /** Si se define: publicar en el muro del grupo (Facebook Groups). Anula profileWallOnly. */
    communityId?: string;
    communityName?: string;
    /** Insignia de creador junto al nombre (muro propio con solicitud aprobada). */
    showCreatorBadge?: boolean;
    /**
     * Muro público de empresa: publica como este negocio aunque el switcher lateral esté en perfil personal.
     * Debe ir con `profileWallOnly` y el JWT debe ser del dueño (valida el API).
     */
    businessComposerProfile?: {
        id: string;
        name: string;
        handle: string;
        avatar_url: string | null;
        avatar_ring_color?: string | null;
    } | null;
    /** Muro de negocio: permite publicar solo para suscriptores si el negocio tiene suscripciones activadas. */
    businessSubscriptionEnabled?: boolean;
    /** Muro personal: permite publicar solo para suscriptores si el perfil tiene suscripciones activadas. */
    personalSubscriptionEnabled?: boolean;
}

export default function CreatePostBox({
    token,
    userId,
    displayName,
    avatarUrl,
    avatarRingColor,
    onPost,
    profileWallOnly = false,
    communityId,
    communityName,
    showCreatorBadge = false,
    businessComposerProfile = null,
    businessSubscriptionEnabled = false,
    personalSubscriptionEnabled = false,
}: Props) {
    const { activeBusinessProfile } = useActiveProfile();
    const effectiveBusiness = businessComposerProfile ?? (activeBusinessProfile ? activeBusinessProfile : null);
    const isBusinessPost = Boolean(effectiveBusiness);

    const finalAvatarUrl = isBusinessPost ? effectiveBusiness!.avatar_url : avatarUrl;
    const finalDisplayName = isBusinessPost ? effectiveBusiness!.name : displayName;
    const finalRingColor = isBusinessPost
        ? (effectiveBusiness!.avatar_ring_color ?? 'pink')
        : avatarRingColor;
    const inGroup = typeof communityId === 'string' && communityId.length > 0;
    const [body, setBody] = useState('');
    const [focused, setFocused] = useState(false);
    const [images, setImages] = useState<ComposerPostImage[]>([]);
    const [uploading, setUploading] = useState(false);
    const [showEmojis, setShowEmojis] = useState(false);
    const [postAudience, setPostAudience] = useState<'public' | 'followers' | 'subscribers'>('public');
    const [photoSourceOpen, setPhotoSourceOpen] = useState(false);
    const [composerLinkPreview, setComposerLinkPreview] = useState<LinkPreviewRecord | null>(null);
    const [composerLinkLoading, setComposerLinkLoading] = useState(false);
    const previewAbortRef = useRef<AbortController | null>(null);
    const subscriptionEnabled = isBusinessPost ? businessSubscriptionEnabled : personalSubscriptionEnabled;

    useEffect(() => {
        if (!subscriptionEnabled) {
            setPostAudience((p) => (p === 'subscribers' ? 'public' : p));
        }
    }, [subscriptionEnabled]);

    useEffect(() => {
        const url = extractFirstUnfurlUrl(body);
        if (!url) {
            previewAbortRef.current?.abort();
            setComposerLinkPreview(null);
            setComposerLinkLoading(false);
            return;
        }
        const timer = window.setTimeout(async () => {
            previewAbortRef.current?.abort();
            const ac = new AbortController();
            previewAbortRef.current = ac;
            setComposerLinkLoading(true);
            try {
                const { data: sess } = await supabase.auth.getSession();
                const authToken = (sess.session?.access_token || token || '').trim();
                if (!authToken) {
                    setComposerLinkLoading(false);
                    return;
                }
                const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, {
                    headers: { authorization: `Bearer ${authToken}` },
                    signal: ac.signal,
                });
                const j = (await res.json().catch(() => ({}))) as { preview?: LinkPreviewRecord | null };
                if (!ac.signal.aborted) setComposerLinkPreview(j.preview ?? null);
            } catch {
                if (!ac.signal.aborted) setComposerLinkPreview(null);
            } finally {
                if (!ac.signal.aborted) setComposerLinkLoading(false);
            }
        }, 600);
        return () => {
            window.clearTimeout(timer);
        };
    }, [body, token]);
    const showAudiencePicker = profileWallOnly && !inGroup;

    const audienceSelectTitle =
        'Público: perfil, muro global y feed social. Privado: solo tu perfil y el feed social de quienes te siguen; no en el muro global. ' +
        (subscriptionEnabled
            ? 'Suscriptores: solo usuarios con suscripción activa y pagada al momento (el servidor lo comprueba).'
            : 'Suscriptores: activa suscripciones en tu perfil para usar esta opción.');
    const galleryFileRef = useRef<HTMLInputElement>(null);
    const cameraFileRef = useRef<HTMLInputElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);
    const offerPhotoSourceSheet = useOfferMediaSourceSheet();

    const openPhotoPicker = () => {
        if (offerPhotoSourceSheet) setPhotoSourceOpen(true);
        else galleryFileRef.current?.click();
    };

    const {
        showMenu: showMentionMenu,
        users: mentionUsers,
        loading: mentionLoading,
        focusedIndex: mentionFocusedIndex,
        handleTextChange: handleMentionChange,
        handleKeyDown: handleMentionKeyDown,
        insertMention
    } = useMentionAutocomplete(token, body, setBody, textareaRef);

    const placeholderFirstName = (finalDisplayName.split(/\s+/).filter(Boolean)[0] || finalDisplayName || 'Usuario').trim();
    const initial = (finalDisplayName[0] || 'U').toUpperCase();
    const isExpanded = focused || body.trim().length > 0 || images.length > 0;
    const canSubmit = (body.trim().length > 0 || images.length > 0) && !uploading;
    const composerRingVariant = finalRingColor !== undefined ? 'profile' : 'composerPlaceholder';
    const composerRingColorKey = normalizeAvatarRingColor(finalRingColor);

    const toolbarActionClass =
        'flex items-center gap-1.5 text-[13px] font-semibold text-gray-600 hover:bg-gray-50 px-3 py-2 rounded-full transition-colors disabled:opacity-40 whitespace-nowrap';
    const toolbarIconClass = 'w-5 h-5 shrink-0 text-gray-500';
    const quickBarActionClass =
        'flex flex-1 min-w-0 items-center justify-center gap-2 text-[13px] font-semibold text-gray-600 hover:bg-gray-50 py-2 rounded-xl transition-colors';
    /** Abre hacia arriba: evita recorte por ancestros con overflow o bordes de pantalla bajos. */
    const emojiPopoverWrapClass =
        'absolute left-1/2 bottom-full z-[120] mb-3 max-w-[min(100vw-1rem,340px)] -translate-x-1/2 animate-in slide-in-from-bottom-2 zoom-in-95 duration-100';


    const handleFiles = (files: FileList | null) => {
        if (!files) return;
        const remaining = 15 - images.length;
        const picked = Array.from(files);
        let firstReject: string | null = null;
        let rejectCount = 0;
        const accepted: ComposerPostImage[] = [];

        let currentVideosCount = images.filter((x) => x.kind === 'file' && isPostVideoFile(x.file)).length;

        for (const file of picked) {
            const err = validatePostAttachmentFile(file);
            if (err) {
                rejectCount += 1;
                if (!firstReject) firstReject = err;
                continue;
            }
            if (isPostVideoFile(file)) {
                if (currentVideosCount >= 1) {
                    rejectCount += 1;
                    if (!firstReject) firstReject = 'Solo se permite un máximo de 1 vídeo por publicación.';
                    continue;
                }
                currentVideosCount++;
            }
            accepted.push({ kind: 'file', file, preview: URL.createObjectURL(file) });
        }
        if (firstReject) {
            alert(rejectCount > 1 ? `${firstReject} (${rejectCount} archivos rechazados).` : firstReject);
        }
        const newFiles = accepted.slice(0, remaining);
        if (newFiles.length === 0) return;
        setImages(p => [...p, ...newFiles]);
        setFocused(true);
    };

    const removeImage = (idx: number) => {
        setImages(p => p.filter((_, i) => i !== idx));
    };

    const looksLikeVideoByName = (name: string): boolean => /\.(mp4|webm|ogg)$/i.test(name.trim());

    const uploadPostVideoViaServerFallback = async (file: File, authToken: string): Promise<string> => {
        const form = new FormData();
        form.append('purpose', 'post');
        form.append('files', file);
        const res = await fetch('/api/social/upload', {
            method: 'POST',
            headers: { authorization: `Bearer ${authToken}` },
            body: form,
        });
        const data = await res.json().catch(() => ({} as any));
        if (!res.ok || !Array.isArray(data?.urls) || !data.urls[0]) {
            throw new Error(data?.error || `No se pudo subir el video ${file.name}`);
        }
        return data.urls[0] as string;
    };

    const uploadPostVideoDirectToR2 = async (file: File, authToken: string): Promise<string> => {
        const initRes = await fetch('/api/social/upload/direct/init', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({
                filename: file.name,
                mimeType: file.type,
                size: file.size,
            }),
        });
        const initData = await initRes.json().catch(() => ({} as any));
        if (!initRes.ok || !initData?.uploadUrl || !initData?.key) {
            throw new Error(initData?.error || `No se pudo iniciar la subida de ${file.name}`);
        }

        try {
            const putRes = await fetch(initData.uploadUrl as string, {
                method: 'PUT',
                headers: {
                    'Content-Type': (initData.contentType as string) || file.type || 'application/octet-stream',
                },
                body: file,
            });
            if (!putRes.ok) {
                throw new Error(`R2 rechazó el archivo ${file.name} (${putRes.status})`);
            }
        } catch {
            // Fallback para vídeos con metadatos/MIME raros (p.ej. exportados por herramientas IA).
            // Mantiene compatibilidad sin bloquear la publicación.
            return uploadPostVideoViaServerFallback(file, authToken);
        }

        const completeRes = await fetch('/api/social/upload/direct/complete', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                authorization: `Bearer ${authToken}`,
            },
            body: JSON.stringify({ key: initData.key }),
        });
        const completeData = await completeRes.json().catch(() => ({} as any));
        if (!completeRes.ok || !completeData?.url) {
            throw new Error(completeData?.error || `No se pudo confirmar la subida de ${file.name}`);
        }

        return completeData.url as string;
    };

    const handleSubmit = async () => {
        if (!body.trim() && images.length === 0) return;
        setUploading(true);

        const { data: authUser, error: authUserErr } = await supabase.auth.getUser();
        if (authUserErr || !authUser.user) {
            alert('Tu sesión expiró. Inicia sesión de nuevo.');
            window.location.href = '/login';
            setUploading(false);
            return;
        }
        const { data: sessSnap } = await supabase.auth.getSession();
        const authToken = (sessSnap.session?.access_token || token || '').trim();
        if (!authToken) {
            alert('Tu sesión expiró. Inicia sesión de nuevo.');
            window.location.href = '/login';
            setUploading(false);
            return;
        }

        let uploadedUrls: string[] = [];

        if (images.length > 0) {
            try {
                // Upload files individually or in small batches to prevent 413 Payload Too Large on Vercel
                const uploadPromises = images.map(async (row) => {
                    if (row.kind === 'sticker') return row.preview;

                    const { file } = row;
                    if (isPostVideoFile(file)) {
                        return uploadPostVideoDirectToR2(file, authToken);
                    }

                    const form = new FormData();
                    form.append('purpose', 'post');
                    form.append('files', file);
                    const res = await fetch('/api/social/upload', {
                        method: 'POST',
                        headers: { authorization: `Bearer ${authToken}` },
                        body: form,
                    });

                    if (!res.ok) {
                        // Fallback de seguridad: si el nombre parece vídeo, reintentar SIEMPRE por flujo directo R2.
                        if (looksLikeVideoByName(file.name)) {
                            return uploadPostVideoDirectToR2(file, authToken);
                        }
                        let errText = 'Error de red';
                        if (res.status === 413) {
                            const mb = (file.size / (1024 * 1024)).toFixed(1);
                            errText = `El archivo ${file.name} pesa ${mb}MB y excede el límite del servidor para esta subida.`;
                            throw new Error(errText);
                        }
                        try {
                            const d = await res.json();
                            errText = d.error || errText;
                        } catch {
                            const mb = (file.size / (1024 * 1024)).toFixed(1);
                            errText = `El archivo ${file.name} (${mb}MB) es demasiado grande o hubo un error del servidor.`;
                        }
                        throw new Error(errText);
                    }

                    const data = await res.json();
                    if (!data.urls || data.urls.length === 0) {
                        throw new Error(`El archivo ${file.name} no regresó enlaces URL.`);
                    }
                    return data.urls[0] as string;
                });

                const settled = await Promise.allSettled(uploadPromises);
                const failures = settled.filter(r => r.status === 'rejected');
                const successes = settled.filter(r => r.status === 'fulfilled') as PromiseFulfilledResult<string>[];

                if (failures.length > 0) {
                    const errReasons = failures.map(r => (r as PromiseRejectedResult).reason.message).join('\n');
                    const publishTextOnly = confirm(
                        `Hubo errores subiendo algunos archivos:\n\n${errReasons}\n\n¿Deseas publicar solo el texto (si lo hay) y las imágenes que sí se subieron (${successes.length})?`
                    );
                    if (!publishTextOnly) {
                        setUploading(false);
                        return; // Cancela la publicación
                    }
                }

                uploadedUrls = successes.map(s => s.value);
                
                if (!body.trim() && uploadedUrls.length === 0) {
                    alert('No se pudo subir ningún archivo y no hay texto. Operación cancelada.');
                    setUploading(false);
                    return;
                }
            } catch (err: any) {
                alert(`Fallo general subiendo archivos: ${err.message || 'Error desconocido'}`);
                setUploading(false);
                return;
            }
        }

        // Create post
        const res = await fetch('/api/social/posts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', authorization: `Bearer ${authToken}` },
            body: JSON.stringify({
                body: body.trim(),
                images: uploadedUrls,
                ...(inGroup ? { community_id: communityId } : {}),
                ...(isBusinessPost ? { business_profile_id: effectiveBusiness!.id } : {}),
                ...(showAudiencePicker ? { post_audience: postAudience } : {}),
            }),
        });
        const data = await res.json();

        if (res.ok && data.post) {
            if (data.post.status === 'pending') {
                alert('Tu publicación ha sido enviada a un administrador para su aprobación.');
            } else {
                onPost(data.post);
            }
            setBody('');
            setImages([]);
            setComposerLinkPreview(null);
            setFocused(false);
            setPostAudience('public');
        } else {
            const msg =
                res.status === 401
                    ? 'Sesión no válida o expirada. Recarga la página o vuelve a iniciar sesión.'
                    : data.error || 'Error al publicar. Intenta de nuevo.';
            alert(msg);
        }
        setUploading(false);
    };

    const handleCancel = () => {
        setBody('');
        setImages([]);
        setComposerLinkPreview(null);
        setFocused(false);
        setShowEmojis(false);
        setPostAudience('public');
    };

    const appendEmojiFromPicker = (emoji: string) => {
        const textarea = textareaRef.current;
        if (!textarea) {
            setBody((prev) => prev + emoji);
        } else {
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            const newBody = body.substring(0, start) + emoji + body.substring(end);
            setBody(newBody);
            const newPos = start + emoji.length;
            setTimeout(() => {
                textarea.focus();
                textarea.setSelectionRange(newPos, newPos);
            }, 10);
        }
        setShowEmojis(false);
        setFocused(true);
    };

    const appendPremiumShortcode = (shortcode: string) => {
        const textarea = textareaRef.current;
        const insertText = `${shortcode} `;
        if (!textarea) {
            setBody((prev) => prev + insertText);
        } else {
            const start = textarea.selectionStart;
            const end = textarea.selectionEnd;
            const newBody = body.substring(0, start) + insertText + body.substring(end);
            setBody(newBody);
            const newPos = start + insertText.length;
            setTimeout(() => {
                textarea.focus();
                textarea.setSelectionRange(newPos, newPos);
            }, 10);
        }
        setShowEmojis(false);
        setFocused(true);
    };

    const handleTagClick = (e: React.MouseEvent) => {
        e.preventDefault();
        const textarea = textareaRef.current;
        if (!textarea) {
            setBody(prev => prev + (prev.endsWith(' ') || prev.length === 0 ? '@' : ' @'));
            setFocused(true);
            return;
        }
        // Insert @ at cursor position, preserving surrounding text
        const start = textarea.selectionStart ?? body.length;
        const end = textarea.selectionEnd ?? body.length;
        const prefix = body.slice(0, start);
        const suffix = body.slice(end);
        const insert = (prefix.length === 0 || prefix.endsWith(' ')) ? '@' : ' @';
        const newBody = prefix + insert + suffix;
        setBody(newBody);
        setFocused(true);
        // Move cursor right after the @ we just inserted
        const newPos = start + insert.length;
        setTimeout(() => {
            textarea.focus();
            textarea.setSelectionRange(newPos, newPos);
        }, 0);
    };

    return (
        <div className="relative z-20 overflow-visible rounded-3xl border border-gray-100 bg-white px-4 pb-3 pt-4 shadow-sm">
            <div className="flex items-start gap-3">
                <Link
                    href={
                        isBusinessPost && effectiveBusiness
                            ? `/negocio/${encodeURIComponent(String(effectiveBusiness.handle || '').replace(/^@+/, ''))}`
                            : `/perfil/${encodeURIComponent(userId)}`
                    }
                    className="mt-1 shrink-0 block hover:opacity-90 transition-opacity"
                    aria-label={`Perfil de ${finalDisplayName}`}
                >
                    <ProfileAvatarRingFrame
                        variant={composerRingVariant}
                        colorKey={composerRingColorKey}
                        className="h-10 w-10"
                    >
                        {finalAvatarUrl ? (
                            <img src={finalAvatarUrl} alt="" className="h-full w-full object-cover" loading="lazy" decoding="async" />
                        ) : (
                            <span className="flex h-full w-full items-center justify-center text-sm font-semibold text-gray-500">
                                {initial}
                            </span>
                        )}
                    </ProfileAvatarRingFrame>
                </Link>

                <div className="flex-1 right-0 relative flex flex-col group min-w-0">
                    <div className="flex flex-col gap-0.5 min-w-0 mb-2">
                        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                            <span className="text-sm font-bold text-gray-900 truncate">{finalDisplayName}</span>
                            {!isBusinessPost && profileWallOnly && showCreatorBadge ? <ContentCreatorBadgeIcon size="md" /> : null}
                            {showAudiencePicker ? (
                                <>
                                    <span className="text-gray-300 text-[12px] leading-none select-none shrink-0" aria-hidden>
                                        ·
                                    </span>
                                    <label className="relative inline-flex items-center shrink-0">
                                        <span className="sr-only">Quién puede ver esta publicación</span>
                                        <select
                                            value={postAudience}
                                            title={audienceSelectTitle}
                                            onChange={(e) =>
                                                setPostAudience(e.target.value as 'public' | 'followers' | 'subscribers')
                                            }
                                            className="appearance-none cursor-pointer rounded border border-gray-200 bg-white pl-1.5 pr-5 py-0.5 text-[11px] font-normal text-gray-500 shadow-none outline-none hover:border-gray-300 focus:border-gray-300 max-w-[9.5rem]"
                                        >
                                            <option value="public">Público</option>
                                            <option value="followers">Privado</option>
                                            {subscriptionEnabled ? <option value="subscribers">Suscriptores</option> : null}
                                        </select>
                                        <ChevronDown
                                            className="pointer-events-none absolute right-1 top-1/2 h-3 w-3 -translate-y-1/2 text-gray-400"
                                            aria-hidden
                                        />
                                    </label>
                                </>
                            ) : null}
                        </div>
                        {isBusinessPost && effectiveBusiness?.handle ? (
                            <span className="text-[11px] text-gray-400 font-medium">
                                @{String(effectiveBusiness.handle).replace(/^@+/, '')}
                            </span>
                        ) : null}
                        {isBusinessPost ? <span className="text-[10px] text-gray-400 font-medium">Empresa</span> : null}
                    </div>
                    <div className={`relative w-full rounded-2xl transition-colors bg-gray-100 hover:bg-gray-200/60 flex flex-col focus-within:bg-gray-50 focus-within:ring-1 focus-within:ring-gray-300 ${isExpanded ? 'min-h-[100px] p-4 bg-gray-50 ring-1 ring-gray-200' : 'p-2.5 px-4 items-center justify-center'}`}>
                        <textarea
                            ref={textareaRef}
                            value={body}
                            onFocus={() => setFocused(true)}
                            onChange={handleMentionChange}
                            onKeyDown={handleMentionKeyDown}
                            placeholder={
                                inGroup
                                    ? `¿Qué quieres compartir con el grupo${communityName ? ` «${communityName}»` : ''}?`
                                    : `¿Qué estás pensando, ${placeholderFirstName}?`
                            }
                            rows={isExpanded ? 3 : 1}
                            maxLength={2000}
                            className="w-full text-base text-gray-800 placeholder-gray-500 resize-none outline-none leading-relaxed bg-transparent"
                            style={{ fontFamily: 'inherit' }}
                        />
                        
                        {isExpanded && (
                            <div className="flex items-center justify-between text-[11px] text-gray-400 mt-2 w-full gap-2">
                                <span className="flex items-center gap-1 min-w-0">
                                    {inGroup ? (
                                        <>
                                            <Users className="w-3 h-3 shrink-0" />
                                            <span className="truncate max-w-[200px]">
                                                En grupo{communityName ? `: ${communityName}` : ''}
                                            </span>
                                        </>
                                    ) : showAudiencePicker ? (
                                        <span className="truncate font-normal text-gray-400">
                                            {postAudience === 'public'
                                                ? 'Público'
                                                : postAudience === 'followers'
                                                  ? 'Privado'
                                                  : 'Suscriptores'}
                                        </span>
                                    ) : (
                                        <>
                                            <Globe className="w-3 h-3 shrink-0" /> Público
                                        </>
                                    )}
                                </span>
                                <span className={body.length > 1800 ? 'text-orange-500 font-semibold shrink-0' : 'shrink-0'}>
                                    {body.length}/2000
                                </span>
                            </div>
                        )}

                        {isExpanded && body.trim() && (body.includes('[s:') || body.includes('@')) && (
                            <div className="mt-3 p-3 bg-white/60 border border-gray-200/50 rounded-2xl shadow-[inset_0_1px_3px_rgba(0,0,0,0.02)] animate-in fade-in slide-in-from-top-1 duration-300">
                                <div className="flex items-center gap-1.5 mb-2 opacity-30">
                                    <div className="h-[1px] flex-1 bg-gray-300" />
                                    <span className="text-[9px] font-black uppercase tracking-[0.2em] text-gray-500">Vista Previa</span>
                                    <div className="h-[1px] flex-1 bg-gray-300" />
                                </div>
                                <FormattedText 
                                    text={body} 
                                    className="text-[15px] leading-relaxed text-gray-800" 
                                    emojiSize="2.2em" 
                                />
                            </div>
                        )}
                        
                        <MentionDropdown 
                            showMenu={showMentionMenu} 
                            users={mentionUsers} 
                            loading={mentionLoading} 
                            focusedIndex={mentionFocusedIndex} 
                            onSelect={insertMention} 
                        />
                    </div>
                </div>
            </div>

            {/* Expandable body tools */}
            {isExpanded && (
                <div className="pl-[52px] mt-3 space-y-3">
                    {/* Image previews */}
                    {images.length > 0 && (
                        <div className={`grid gap-3 rounded-xl ${images.length === 1 ? 'grid-cols-1' : 'grid-cols-2'}`}>
                            {images.map((img, i) => {
                                const isSticker = img.kind === 'sticker' || (img.kind === 'file' && img.preview.includes('/emojis/'));
                                
                                return (
                                    <div key={i} className={`relative flex items-center justify-center rounded-2xl overflow-hidden transition-all ${
                                        isSticker 
                                            ? 'bg-transparent h-9 py-1 w-fit' 
                                            : 'aspect-video bg-gray-100 rounded-xl'
                                    }`}>
                                        {img.kind === 'file' && isPostVideoFile(img.file) ? (
                                            <video src={img.preview} className="w-full h-full object-cover" muted playsInline controls preload="metadata" />
                                        ) : (
                                            <img 
                                                src={img.preview} 
                                                alt="" 
                                                className={isSticker ? 'h-full w-auto object-contain' : 'w-full h-full object-cover'} 
                                            />
                                        )}
                                        <button onClick={() => removeImage(i)}
                                            className="absolute top-1.5 right-1.5 bg-black/60 text-white rounded-full w-6 h-6 flex items-center justify-center hover:bg-black/80 shadow z-10 transition-colors">
                                            <X className="w-3 h-3" />
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {composerLinkLoading ? (
                        <p className="text-xs text-gray-500 flex items-center gap-2">
                            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                            Cargando vista previa del enlace…
                        </p>
                    ) : null}
                    {!composerLinkLoading && composerLinkPreview ? (
                        <LinkPreviewCard preview={composerLinkPreview} />
                    ) : null}

                    {/* Action bar attached to bottom of expanding area */}
                     <div className="flex flex-wrap items-center justify-between gap-y-2 overflow-visible pt-1">
                        <div className="flex min-w-0 flex-wrap items-center gap-0.5 sm:gap-1">
                             <input
                                ref={galleryFileRef}
                                type="file"
                                accept={POST_MEDIA_FILE_ACCEPT}
                                multiple
                                className="hidden"
                                onChange={(e) => {
                                    handleFiles(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                            <input
                                ref={cameraFileRef}
                                type="file"
                                accept={POST_MEDIA_FILE_ACCEPT}
                                capture="environment"
                                className="hidden"
                                onChange={(e) => {
                                    handleFiles(e.target.files);
                                    e.target.value = '';
                                }}
                            />
                             <button
                                type="button"
                                onClick={openPhotoPicker}
                                disabled={images.length >= 15}
                                className={toolbarActionClass}
                                title="Foto / video">
                                <ImageIcon className={toolbarIconClass} />
                                <span className="hidden sm:inline">Foto / vídeo{images.length > 0 ? ` (${images.length}/15)` : ''}</span>
                            </button>
                            
                            <div className="relative z-[130] shrink-0">
                                <button
                                    type="button"
                                    onClick={(e) => {
                                        e.preventDefault();
                                        setShowEmojis(!showEmojis);
                                        setFocused(true);
                                    }}
                                    className={toolbarActionClass}
                                    title="Emojis"
                                    aria-expanded={showEmojis}
                                >
                                    <Smile className={toolbarIconClass} />
                                    <span className="hidden sm:inline">Emojis</span>
                                </button>
                                {showEmojis && (
                                    <div className={emojiPopoverWrapClass}>
                                        <PremiumEmojiPicker
                                            onSelectEmoji={appendEmojiFromPicker}
                                            onSelectPremiumShortcode={appendPremiumShortcode}
                                            onSelectSticker={(url) => {
                                                setImages((p) => [...p, { kind: 'sticker', preview: url }]);
                                                setShowEmojis(false);
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            <button type="button" onClick={handleTagClick} className={toolbarActionClass} title="Etiquetar personas">
                                <AtSign className={toolbarIconClass} />
                                <span className="hidden sm:inline">Etiquetar</span>
                            </button>

                            <Link
                                href="/live/preview?event_type=venta_live"
                                className={`${toolbarActionClass} no-underline`}
                                title="Iniciar transmisión (estudio)"
                            >
                                <Video className={toolbarIconClass} />
                                <span className="hidden sm:inline">En vivo</span>
                            </Link>
                        </div>
                        
                        <div className="flex items-center gap-2 ml-auto">
                             <button onClick={handleCancel}
                                className="px-3 py-1.5 text-xs font-semibold text-gray-500 hover:bg-gray-100 rounded-xl transition-colors">
                                Cancelar
                            </button>
                            <button onClick={handleSubmit} disabled={!canSubmit}
                                className="px-5 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1.5 shadow-sm hover:shadow-md">
                                {uploading && <Loader2 className="w-4 h-4 animate-spin" />}
                                Publicar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Bottom quick bar (when collapsed) */}
            {!isExpanded && (
                <div className="relative z-[130] mt-1 flex items-center gap-1 overflow-visible pt-1 pl-[52px]">
                    <button
                        type="button"
                        onClick={() => {
                            setFocused(true);
                            setTimeout(() => openPhotoPicker(), 50);
                        }}
                        className={quickBarActionClass}
                        title="Foto / video"
                    >
                        <ImageIcon className={toolbarIconClass} /> <span className="hidden sm:inline">Foto / video</span>
                    </button>

                    <div className="relative z-[130] flex min-w-0 flex-1 justify-center overflow-visible">
                        <button
                            type="button"
                            onClick={(e) => {
                                e.preventDefault();
                                setShowEmojis(!showEmojis);
                                setFocused(true);
                            }}
                            className={quickBarActionClass}
                            title="Emojis"
                            aria-expanded={showEmojis}
                        >
                            <Smile className={toolbarIconClass} /> <span className="hidden sm:inline">Emojis</span>
                        </button>
                        {showEmojis && (
                            <div className={emojiPopoverWrapClass}>
                                <PremiumEmojiPicker
                                    onSelectEmoji={appendEmojiFromPicker}
                                    onSelectPremiumShortcode={appendPremiumShortcode}
                                    onSelectSticker={(url) => {
                                        setImages((p) => [...p, { kind: 'sticker', preview: url }]);
                                        setShowEmojis(false);
                                        setFocused(true);
                                    }}
                                />
                            </div>
                        )}
                    </div>

                    <button type="button" onClick={handleTagClick} className={quickBarActionClass} title="Etiquetar">
                        <AtSign className={toolbarIconClass} /> <span className="hidden sm:inline">Etiquetar</span>
                    </button>

                    <Link href="/live/preview?event_type=venta_live" className={`${quickBarActionClass} no-underline`} title="Iniciar transmisión (estudio)">
                        <Video className={toolbarIconClass} /> <span className="hidden sm:inline">En vivo</span>
                    </Link>
                </div>
            )}

            <MediaSourceSheet
                open={photoSourceOpen}
                title="Fotos y vídeos para la publicación"
                onClose={() => setPhotoSourceOpen(false)}
                onPickGallery={() => galleryFileRef.current?.click()}
                onPickCamera={() => cameraFileRef.current?.click()}
            />
        </div>
    );
}
