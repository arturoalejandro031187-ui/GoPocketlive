'use client';

import { useState, useEffect, useRef } from 'react';
import { supabase } from '@/lib/supabase/client';
import { PROFILES_IS_BOT_MIGRATION_SQL } from '@/lib/admin/profilesIsBotMigrationSql';
import { Check, Copy, Image as ImageIcon, Loader2, Search, Upload, User, Youtube, X } from 'lucide-react';
import { isPostVideoFile, POST_MEDIA_FILE_ACCEPT } from '@/lib/social/postAttachmentMedia';
import { CoverPanOverlay } from '@/components/social/CoverPanOverlay';
import { CoverFocalSlider } from '@/components/social/CoverFocalSlider';

function looksLikeMissingIsBotColumn(message: string | null | undefined): boolean {
    if (!message || typeof message !== 'string') return false;
    const m = message.toLowerCase();
    return m.includes('is_bot') || m.includes('profiles.is_bot') || m.includes('falta la columna');
}

const SQL_MARK_ONE_BOT = `-- El id es el mismo que en Auth (tabla auth.users / UUID del usuario)
UPDATE profiles SET is_bot = true WHERE id = 'PEGA-AQUÍ-EL-UUID';

-- Comprobar cuántos bots hay:
-- SELECT id, nickname, full_name, is_bot FROM profiles WHERE is_bot = true LIMIT 20;`;

export default function AdminPublicarBotsClient() {
    const [token, setToken] = useState('');
    const [search, setSearch] = useState('');
    const [users, setUsers] = useState<any[]>([]);
    const [usersError, setUsersError] = useState<string | null>(null);
    const [selectedUser, setSelectedUser] = useState<any | null>(null);
    const [loadingUsers, setLoadingUsers] = useState(false);
    const stepsAfterPickRef = useRef<HTMLDivElement>(null);

    const [editFullName, setEditFullName] = useState('');
    const [editNickname, setEditNickname] = useState('');

    const [communitySearch, setCommunitySearch] = useState('');
    const [communities, setCommunities] = useState<any[]>([]);
    const [selectedCommunity, setSelectedCommunity] = useState<any | null>(null);

    const [postContent, setPostContent] = useState('');
    const [youtubeUrl, setYoutubeUrl] = useState('');
    const [fakeReactions, setFakeReactions] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [previews, setPreviews] = useState<string[]>([]);
    const [posting, setPosting] = useState(false);
    const [successMsg, setSuccessMsg] = useState('');

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const coverInputRef = useRef<HTMLInputElement>(null);
    const mediaInputRef = useRef<HTMLInputElement>(null);

    const [updatingProfile, setUpdatingProfile] = useState(false);
    const [botFocalX, setBotFocalX] = useState(0.5);
    const [botFocalY, setBotFocalY] = useState(0.5);
    const [showBotFocal, setShowBotFocal] = useState(false);

    /** null = sin comprobar; true/false según /api/admin/bots/schema-status */
    const [botSchemaReady, setBotSchemaReady] = useState<boolean | null>(null);
    const [migrationSql, setMigrationSql] = useState('');
    const [schemaRefresh, setSchemaRefresh] = useState(0);
    const [applyingMigration, setApplyingMigration] = useState(false);
    const [migrationFeedback, setMigrationFeedback] = useState<string | null>(null);
    const [liveSupabaseHost, setLiveSupabaseHost] = useState<string | null>(null);
    const [liveConfigMode, setLiveConfigMode] = useState<'separate' | 'mono' | null>(null);

    useEffect(() => {
        return () => {
            previews.forEach(p => {
                if (p.startsWith('blob:')) URL.revokeObjectURL(p);
            });
        };
    }, []);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            if (data.session) setToken(data.session.access_token);
        });
        const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
            if (session) setToken(session.access_token);
        });
        return () => subscription.unsubscribe();
    }, []);

    useEffect(() => {
        if (!token) return;
        let cancelled = false;
        (async () => {
            try {
                const res = await fetch('/api/admin/bots/schema-status', {
                    headers: { authorization: `Bearer ${token}` },
                });
                const j = await res.json().catch(() => ({}));
                if (cancelled) return;
                if (typeof j.live_supabase_host === 'string' || j.live_supabase_host === null) {
                    setLiveSupabaseHost(j.live_supabase_host ?? null);
                }
                if (j.live_config_mode === 'separate' || j.live_config_mode === 'mono') {
                    setLiveConfigMode(j.live_config_mode);
                }
                if (res.ok && j.is_bot_ready === false && typeof j.sql === 'string') {
                    setBotSchemaReady(false);
                    setMigrationSql(j.sql);
                    return;
                }
                if (res.ok && j.is_bot_ready === true) {
                    setBotSchemaReady(true);
                    setMigrationSql('');
                    return;
                }
                setBotSchemaReady(null);
            } catch {
                if (!cancelled) setBotSchemaReady(null);
            }
        })();
        return () => {
            cancelled = true;
        };
    }, [token, schemaRefresh]);

    useEffect(() => {
        if (!token) return;
        const timer = setTimeout(async () => {
            setLoadingUsers(true);
            setUsersError(null);
            try {
                const res = await fetch(`/api/admin/bots/users?q=${encodeURIComponent(search)}`, {
                    headers: { authorization: `Bearer ${token}` },
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) {
                    setUsers([]);
                    const errMsg = typeof json.error === 'string' ? json.error : `Error ${res.status}`;
                    if (looksLikeMissingIsBotColumn(errMsg)) {
                        setBotSchemaReady(false);
                        setMigrationSql(PROFILES_IS_BOT_MIGRATION_SQL);
                        setUsersError(null);
                        if (typeof json.live_supabase_host === 'string' || json.live_supabase_host === null) {
                            setLiveSupabaseHost(json.live_supabase_host ?? null);
                        }
                        if (json.live_config_mode === 'separate' || json.live_config_mode === 'mono') {
                            setLiveConfigMode(json.live_config_mode);
                        }
                    } else {
                        setUsersError(errMsg);
                    }
                    return;
                }
                const list = Array.isArray(json.users) ? json.users : [];
                setUsers(list);
            } catch (err) {
                console.error(err);
                setUsers([]);
                setUsersError('No se pudo cargar el listado. Revisa la consola o tu conexión.');
            } finally {
                setLoadingUsers(false);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [search, token, schemaRefresh]);

    useEffect(() => {
        if (!token || communitySearch.length < 2) {
            if (communitySearch.length === 0) setCommunities([]);
            return;
        }
        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`/api/admin/bots/communities?q=${encodeURIComponent(communitySearch)}`, {
                    headers: { authorization: `Bearer ${token}` }
                });
                const json = await res.json();
                if (json.communities) setCommunities(json.communities);
            } catch (err) {
                console.error(err);
            }
        }, 500);
        return () => clearTimeout(timer);
    }, [communitySearch, token]);

    const handleApplyIsBotMigration = async () => {
        if (!token) return;
        setApplyingMigration(true);
        setMigrationFeedback(null);
        try {
            const res = await fetch('/api/admin/bots/apply-is-bot-migration', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
            });
            const j = await res.json().catch(() => ({}));
            if (j.ok === true) {
                setMigrationFeedback(j.message || 'Migración aplicada.');
                setSchemaRefresh((n) => n + 1);
                return;
            }
            if (j.code === 'NO_DB_URI') {
                setMigrationFeedback(
                    j.message ||
                        'En Vercel no hay DATABASE_URL_LIVE. Copia el SQL de arriba y ejecútalo en Supabase → SQL (proyecto Live).'
                );
                return;
            }
            setMigrationFeedback(
                typeof j.message === 'string' ? j.message : 'No se pudo aplicar. Si no eres admin global, usa el SQL manualmente.'
            );
        } catch {
            setMigrationFeedback('Error de red.');
        } finally {
            setApplyingMigration(false);
        }
    };

    const handleUpdateProfileImage = async (file: File, purpose: 'avatar' | 'cover') => {
        if (!selectedUser || !token) return;
        setUpdatingProfile(true);
        setSuccessMsg('');
        
        try {
            const formData = new FormData();
            formData.append('files', file);
            formData.append('purpose', purpose);
            formData.append('admin_override_bot_id', selectedUser.id);

            const res = await fetch('/api/social/upload', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}` },
                body: formData
            });

            if (!res.ok) throw new Error(await res.text());
            
            setSuccessMsg(`¡${purpose === 'avatar' ? 'Foto de perfil' : 'Portada'} actualizada con éxito!`);
            
            // Actualizar la vista local para que el admin vea el cambio
            if (purpose === 'avatar') {
                setSelectedUser({ ...selectedUser, avatar_url: URL.createObjectURL(file) });
            } else {
                setSelectedUser({ 
                    ...selectedUser, 
                    cover_url: URL.createObjectURL(file),
                    cover_focal_x: 0.5,
                    cover_focal_y: 0.5
                });
                setBotFocalX(0.5);
                setBotFocalY(0.5);
                setShowBotFocal(false);
            }
        } catch (err: any) {
            alert('Error actualizando: ' + err.message);
        } finally {
            setUpdatingProfile(false);
        }
    };

    const handleSelectUser = (u: any) => {
        setSelectedUser(u);
        setEditFullName(u.full_name || '');
        setEditNickname((u.nickname || '').replace(/^@+/, ''));
        setBotFocalX(typeof u.cover_focal_x === 'number' ? u.cover_focal_x : 0.5);
        setBotFocalY(typeof u.cover_focal_y === 'number' ? u.cover_focal_y : 0.5);
        setShowBotFocal(false);
        // setUsers([]);
        setSearch('');
        setUsersError(null);
        requestAnimationFrame(() => {
            stepsAfterPickRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    };

    const handleUpdateFocal = async (x: number, y: number) => {
        if (!selectedUser || !token) return;
        setUpdatingProfile(true);
        try {
            const res = await fetch('/api/admin/bots/profile', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    botId: selectedUser.id,
                    updates: { cover_focal_x: x, cover_focal_y: y }
                })
            });
            if (!res.ok) throw new Error(await res.text());
            setSelectedUser({ ...selectedUser, cover_focal_x: x, cover_focal_y: y });
            setBotFocalX(x);
            setBotFocalY(y);
            setSuccessMsg('¡Encuadre guardado con éxito!');
        } catch (err: any) {
            alert('Error guardando encuadre: ' + err.message);
        } finally {
            setUpdatingProfile(false);
        }
    };

    const handleUpdateNames = async () => {
        if (!selectedUser || !token) return;
        setUpdatingProfile(true);
        setSuccessMsg('');
        try {
            const cleanNickname = editNickname.trim().replace(/[^a-zA-Z0-9_.]/g, '').toLowerCase();
            const res = await fetch('/api/admin/bots/profile', {
                method: 'POST',
                headers: { authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    botId: selectedUser.id,
                    full_name: editFullName.trim(),
                    nickname: cleanNickname
                })
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error || 'Error actualizando perfil');
            setSuccessMsg('¡Datos actualizados con éxito!');
            setSelectedUser({ ...selectedUser, full_name: editFullName.trim(), nickname: cleanNickname });
        } catch (err: any) {
            alert('Error actualizando datos: ' + err.message);
        } finally {
            setUpdatingProfile(false);
        }
    };

    const handlePublishPost = async () => {
        if (!selectedUser || !token) return;
        if (!postContent.trim() && !youtubeUrl && files.length === 0) {
            alert('Escribe algo o sube un archivo.');
            return;
        }

        setPosting(true);
        setSuccessMsg('');
        try {
            let uploadedUrls: string[] = [];
            
            if (files.length > 0) {
                const uploadPromises = files.map(async (file) => {
                    const formData = new FormData();
                    formData.append('files', file);
                    formData.append('purpose', 'post');
                    formData.append('admin_override_bot_id', selectedUser.id);

                    const res = await fetch('/api/social/upload', {
                        method: 'POST',
                        headers: { authorization: `Bearer ${token}` },
                        body: formData
                    });
                    const json = await res.json();
                    if (!res.ok) throw new Error(json.error || `Error subiendo ${file.name}`);
                    return json.urls[0] as string;
                });

                uploadedUrls = await Promise.all(uploadPromises);
            }

            const postRes = await fetch('/api/admin/bots/posts', {
                method: 'POST',
                headers: { 
                    authorization: `Bearer ${token}`,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    botId: selectedUser.id,
                    content: postContent,
                    urls: uploadedUrls,
                    youtube_url: youtubeUrl || null,
                    community_id: selectedCommunity?.id || null,
                    fake_reactions: fakeReactions || 0
                })
            });

            const postJson = await postRes.json();
            if (!postRes.ok) throw new Error(postJson.error || 'Error creando post');

            setSuccessMsg('¡Post publicado con éxito!');
            setPostContent('');
            setYoutubeUrl('');
            
            // Limpiar archivos y previsualizaciones
            previews.forEach(p => {
                if (p.startsWith('blob:')) URL.revokeObjectURL(p);
            });
            setFiles([]);
            setPreviews([]);
            
            setCommunitySearch('');
            setSelectedCommunity(null);
            if (mediaInputRef.current) mediaInputRef.current.value = '';

        } catch (err: any) {
            alert('Error al publicar: ' + err.message);
        } finally {
            setPosting(false);
        }
    };

    return (
        <div className="mx-auto max-w-4xl p-6">
            {botSchemaReady === false && migrationSql ? (
                <div className="mb-6 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 space-y-3 shadow-sm">
                    <p className="font-bold text-base">Falta la columna profiles.is_bot en la base Live</p>
                    {liveSupabaseHost ? (
                        <p className="text-xs font-mono bg-white/90 border border-amber-200 rounded-lg px-3 py-2 break-all">
                            <span className="font-sans font-bold text-amber-950">Este despliegue lee </span>
                            <code>profiles</code>
                            <span className="font-sans font-bold"> desde: </span>
                            <strong>{liveSupabaseHost}</strong>
                            {liveConfigMode === 'separate' ? (
                                <span className="font-sans text-amber-900"> — proyecto Live distinto del Auth</span>
                            ) : liveConfigMode === 'mono' ? (
                                <span className="font-sans text-amber-900"> — mismo proyecto que Auth</span>
                            ) : null}
                            <span className="font-sans block mt-1 text-amber-900">
                                Abre ese proyecto en Supabase y ejecuta el SQL ahí (no en otro ref).
                            </span>
                        </p>
                    ) : null}
                    <p>
                        Sin ella no se puede publicar como bot. Opciones: (1) pega el SQL en{' '}
                        <strong>Supabase → SQL Editor</strong> del proyecto Live, o (2) si eres{' '}
                        <strong>administrador global</strong> y en Vercel existe{' '}
                        <code className="text-xs bg-white/80 px-1 rounded">DATABASE_URL_LIVE</code>, usa el botón de
                        aplicar automático.
                    </p>
                    <textarea
                        readOnly
                        rows={8}
                        className="w-full font-mono text-[11px] leading-relaxed p-3 rounded-xl border border-amber-200 bg-white text-gray-900"
                        value={migrationSql}
                        aria-label="SQL migración is_bot"
                    />
                    <div className="flex flex-wrap gap-2 items-center">
                        <button
                            type="button"
                            onClick={() => {
                                void navigator.clipboard.writeText(migrationSql).then(() => {
                                    setMigrationFeedback('SQL copiado al portapapeles.');
                                });
                            }}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-amber-400 bg-white font-bold text-amber-900 hover:bg-amber-100"
                        >
                            <Copy className="w-4 h-4" /> Copiar SQL
                        </button>
                        <button
                            type="button"
                            disabled={applyingMigration || !token}
                            onClick={() => void handleApplyIsBotMigration()}
                            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-gray-900 text-white font-bold hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {applyingMigration ? (
                                <>
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                    Aplicando…
                                </>
                            ) : (
                                'Aplicar migración (servidor)'
                            )}
                        </button>
                    </div>
                    {migrationFeedback ? (
                        <p className="text-xs font-medium text-amber-900 bg-white/60 rounded-lg px-2 py-1.5 border border-amber-200">
                            {migrationFeedback}
                        </p>
                    ) : null}
                </div>
            ) : null}

            <h1 className="text-2xl font-bold text-gray-900 mb-2">Publicar en nombre de bots</h1>
            <p className="text-sm text-gray-600 mb-6 max-w-2xl">
                Solo se listan perfiles con <code className="text-xs bg-gray-100 px-1 rounded">is_bot = true</code> en el
                proyecto Supabase Live (no aparecen usuarios normales). Si la columna ya existe pero el listado está vacío,
                hay que marcar cada cuenta bot con un <code className="text-xs bg-gray-100 px-1 rounded">UPDATE</code> en SQL.
            </p>

            {/* Buscador de usuario */}
            <div className="bg-white p-6 rounded-2xl shadow-sm border mb-6">
                <h2 className="text-lg font-bold mb-4">1. Selecciona la cuenta bot</h2>
                <div className="relative mb-4">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
                    <input
                        type="text"
                        placeholder="Buscar bot por nickname o nombre…"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-10 pr-4 py-2 border rounded-xl focus:ring-2 focus:ring-[var(--admin-p)]"
                    />
                    {loadingUsers && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin w-5 h-5 text-gray-400" />}
                </div>

                {usersError && (
                    <p className="mt-3 text-sm text-red-600 font-medium rounded-xl border border-red-200 bg-red-50 px-3 py-2">
                        {usersError}
                    </p>
                )}

                {!loadingUsers && !usersError && token && users.length === 0 && !selectedUser && search.trim() !== '' && (
                    <p className="mt-3 text-sm text-gray-500">
                        Ningún bot coincide con la búsqueda. Prueba otro nickname o deja vacío para ver todos los bots
                        marcados.
                    </p>
                )}

                {!loadingUsers && !usersError && token && users.length === 0 && !selectedUser && search.trim() === '' && (
                    <div className="mt-3 space-y-3">
                        {botSchemaReady === true ? (
                            <div className="rounded-xl border border-sky-200 bg-sky-50 p-4 text-sm text-sky-950">
                                <p className="font-bold mb-1">Listado vacío: aún no hay filas con is_bot = true</p>
                                <p className="mb-2">
                                    La base ya tiene la columna; falta marcar las cuentas que quieras usar como bot. El{' '}
                                    <code className="text-xs bg-white px-1 rounded border">id</code> es el UUID del usuario (el
                                    mismo que en <strong>Authentication → Users</strong> en Supabase, proyecto{' '}
                                    {liveSupabaseHost ? (
                                        <code className="text-xs break-all">{liveSupabaseHost}</code>
                                    ) : (
                                        'Live'
                                    )}
                                    ).
                                </p>
                                <textarea
                                    readOnly
                                    rows={5}
                                    className="w-full font-mono text-[11px] p-2 rounded-lg border border-sky-200 bg-white"
                                    value={SQL_MARK_ONE_BOT}
                                />
                                <button
                                    type="button"
                                    onClick={() => {
                                        void navigator.clipboard.writeText(SQL_MARK_ONE_BOT).then(() => {
                                            setMigrationFeedback('SQL de UPDATE copiado.');
                                        });
                                    }}
                                    className="mt-2 inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-sky-300 bg-white text-xs font-bold text-sky-900 hover:bg-sky-100"
                                >
                                    <Copy className="w-3.5 h-3.5" /> Copiar UPDATE
                                </button>
                                <p className="text-xs text-sky-800 mt-2">
                                    Tras ejecutar el SQL en el editor, recarga esta página o borra el buscador para refrescar.
                                </p>
                            </div>
                        ) : botSchemaReady === false ? (
                            <p className="text-sm text-amber-800 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2">
                                Primero aplica la migración de la columna <code className="text-xs">is_bot</code> (aviso
                                amarillo arriba si aparece). Luego marca bots con el UPDATE.
                            </p>
                        ) : (
                            <p className="text-sm text-gray-500">Comprobando esquema…</p>
                        )}
                    </div>
                )}

                {users.length > 0 && !selectedUser && (
                    <div className="border rounded-xl divide-y overflow-y-auto max-h-[300px] mt-4">
                        {users.map(u => (
                            <button
                                type="button"
                                key={u.id}
                                onClick={() => handleSelectUser(u)}
                                className="w-full flex items-center gap-3 p-3 text-left hover:bg-gray-50 transition-colors"
                            >
                                <div className="w-10 h-10 rounded-full bg-gray-200 overflow-hidden shrink-0">
                                    {u.avatar_url ? (
                                        <img src={u.avatar_url} alt="" className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-full h-full p-2 text-gray-400" />
                                    )}
                                </div>
                                <div>
                                    <p className="font-bold">{u.full_name || u.nickname || 'Bot'}</p>
                                    <p className="text-sm text-gray-500">@{u.nickname || u.id.slice(0,8)}</p>
                                </div>
                            </button>
                        ))}
                    </div>
                )}

                {selectedUser && (
                    <div className="flex items-center justify-between p-4 bg-[var(--admin-p-soft)] rounded-xl border border-[var(--admin-p-border-light)] mt-4">
                        <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-full overflow-hidden bg-white border border-[var(--admin-p)]">
                                {selectedUser.avatar_url ? (
                                    <img src={selectedUser.avatar_url} className="w-full h-full object-cover" />
                                ) : (
                                    <User className="w-full h-full p-2 text-gray-400" />
                                )}
                            </div>
                            <div>
                                <p className="font-bold text-gray-900">Actuando como: {selectedUser.full_name}</p>
                                <p className="text-sm text-[var(--admin-p-ink)] font-semibold">@{selectedUser.nickname}</p>
                            </div>
                        </div>
                        <button type="button" onClick={() => setSelectedUser(null)} className="text-sm font-bold text-gray-500 hover:text-red-500">
                            Cambiar
                        </button>
                    </div>
                )}
            </div>

            {selectedUser && (
                <div ref={stepsAfterPickRef} className="space-y-6 scroll-mt-24">
                    {successMsg && (
                        <div className="p-4 bg-green-50 text-green-700 font-bold rounded-xl border border-green-200 flex items-center gap-2">
                            <Check className="w-5 h-5" />
                            {successMsg}
                        </div>
                    )}

                    {/* Actualizar Perfil */}
                    <div className="bg-white p-6 rounded-2xl shadow-sm border">
                        <h2 className="text-lg font-bold mb-4">2. Actualizar datos y apariencia (opcional)</h2>
                        
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">Nombre Completo</label>
                                <input
                                    type="text"
                                    value={editFullName}
                                    onChange={e => setEditFullName(e.target.value)}
                                    placeholder="Ej. Juan Pérez"
                                    className="w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[var(--admin-p)]"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">Nickname (sin @)</label>
                                <input
                                    type="text"
                                    value={editNickname}
                                    onChange={e => setEditNickname(e.target.value)}
                                    placeholder="Ej. juanperez"
                                    className="w-full px-3 py-2 border rounded-xl focus:ring-2 focus:ring-[var(--admin-p)]"
                                />
                            </div>
                            <div className="md:col-span-2">
                                <button
                                    type="button"
                                    onClick={() => void handleUpdateNames()}
                                    disabled={updatingProfile}
                                    className="px-4 py-2 bg-black text-white rounded-xl font-bold hover:bg-gray-800 disabled:opacity-50"
                                >
                                    {updatingProfile ? 'Guardando...' : 'Guardar Nombre y Nickname'}
                                </button>
                            </div>
                        </div>

                        <hr className="my-6 border-gray-100" />

                        <div className="flex flex-wrap gap-4">
                            <input 
                                type="file" ref={avatarInputRef} accept="image/*" className="hidden"
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if(f) handleUpdateProfileImage(f, 'avatar');
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => avatarInputRef.current?.click()}
                                disabled={updatingProfile}
                                className="flex items-center gap-2 px-4 py-2 border rounded-xl font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                <User className="w-4 h-4" /> Cambiar Foto
                            </button>

                            <input 
                                type="file" ref={coverInputRef} accept="image/*" className="hidden"
                                onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    if(f) handleUpdateProfileImage(f, 'cover');
                                }}
                            />
                            <button
                                type="button"
                                onClick={() => coverInputRef.current?.click()}
                                disabled={updatingProfile}
                                className="flex items-center gap-2 px-4 py-2 border rounded-xl font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                            >
                                <Upload className="w-4 h-4" /> {selectedUser.cover_url ? 'Cambiar Portada' : 'Subir Portada'}
                            </button>

                            {selectedUser.cover_url && (
                                <button
                                    type="button"
                                    onClick={() => setShowBotFocal(!showBotFocal)}
                                    className={`flex items-center gap-2 px-4 py-2 border rounded-xl font-bold transition-colors ${showBotFocal ? 'bg-black text-white' : 'text-gray-700 hover:bg-gray-50'}`}
                                >
                                    <ImageIcon className="w-4 h-4" /> Encuadrar
                                </button>
                            )}
                        </div>

                        {showBotFocal && selectedUser.cover_url && (
                            <div className="mt-6 space-y-4">
                                <div className="relative w-full rounded-2xl overflow-hidden bg-gray-100 border group">
                                    <div style={{ paddingTop: '33.3333%' }} />
                                    <div className="absolute inset-0 w-full h-full">
                                        <img
                                            src={selectedUser.cover_url}
                                            alt=""
                                            draggable={false}
                                            className="w-full h-full object-cover pointer-events-none select-none"
                                            style={{
                                                objectPosition: `${(botFocalX * 100).toFixed(2)}% ${(botFocalY * 100).toFixed(2)}%`,
                                                objectFit: 'cover',
                                                willChange: 'object-position',
                                            }}
                                        />
                                        <div className="absolute inset-0 z-10">
                                            <CoverPanOverlay
                                                enabled
                                                focalX={botFocalX}
                                                focalY={botFocalY}
                                                onLive={(x, y) => {
                                                    setBotFocalX(x);
                                                    setBotFocalY(y);
                                                }}
                                                onCommit={handleUpdateFocal}
                                            />
                                        </div>
                                    </div>
                                </div>
                                <div className="max-w-xs">
                                    <CoverFocalSlider
                                        valueX={botFocalX}
                                        valueY={botFocalY}
                                        token={token}
                                        onPreview={(x, y) => {
                                            setBotFocalX(x);
                                            setBotFocalY(y);
                                        }}
                                        onClose={() => setShowBotFocal(false)}
                                        onSaved={(x, y) => {
                                            setBotFocalX(x);
                                            setBotFocalY(y);
                                            setSuccessMsg('Encuadre guardado');
                                        }}
                                        persistToServer={false} // Ya lo manejamos con handleUpdateFocal o similar
                                        onFocalChange={handleUpdateFocal}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Crear Post */}
                    <div className="bg-white p-6 rounded-2xl shadow-sm border">
                        <h2 className="text-lg font-bold mb-4">3. Crear publicación</h2>
                        
                        <div className="space-y-4">
                            {/* Destino */}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">Destino del post</label>
                                {selectedCommunity ? (
                                    <div className="flex items-center justify-between p-3 border rounded-xl bg-gray-50">
                                        <p className="font-bold">Comunidad: {selectedCommunity.name}</p>
                                        <button type="button" onClick={() => setSelectedCommunity(null)} className="text-sm font-bold text-red-500">
                                            Quitar
                                        </button>
                                    </div>
                                ) : (
                                    <div>
                                        <p className="text-sm text-gray-500 mb-2">Por defecto se publica en su Perfil General. Busca una comunidad si quieres publicarlo allí:</p>
                                        <input
                                            type="text"
                                            placeholder="Buscar comunidad..."
                                            value={communitySearch}
                                            onChange={(e) => setCommunitySearch(e.target.value)}
                                            className="w-full px-4 py-2 border rounded-xl text-sm"
                                        />
                                        {communities.length > 0 && (
                                            <div className="mt-2 border rounded-xl divide-y">
                                                {communities.map(c => (
                                                    <button
                                                        type="button"
                                                        key={c.id}
                                                        onClick={() => {
                                                            setSelectedCommunity(c);
                                                            setCommunities([]);
                                                            setCommunitySearch('');
                                                        }}
                                                        className="w-full text-left p-2 hover:bg-gray-50 text-sm font-bold"
                                                    >
                                                        {c.name}
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {/* Contenido (Frase) */}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">Texto o Frase</label>
                                <textarea
                                    value={postContent}
                                    onChange={(e) => setPostContent(e.target.value)}
                                    placeholder="¿Qué quieres decir?"
                                    className="w-full p-4 border rounded-xl min-h-[100px] resize-none focus:ring-2 focus:ring-[var(--admin-p)]"
                                />
                            </div>

                            {/* Multimedia */}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">Multimedia (Foto / Video)</label>
                                <input
                                    type="file"
                                    ref={mediaInputRef}
                                    accept={POST_MEDIA_FILE_ACCEPT}
                                    multiple
                                    className="hidden"
                                    onChange={(e) => {
                                        if (e.target.files) {
                                            const picked = Array.from(e.target.files);
                                            const newPreviews = picked.map(f => URL.createObjectURL(f));
                                            setFiles(prev => [...prev, ...picked]);
                                            setPreviews(prev => [...prev, ...newPreviews]);
                                        }
                                        if (e.target) e.target.value = '';
                                    }}
                                />
                                <div className="flex gap-4">
                                    <button
                                        type="button"
                                        onClick={() => mediaInputRef.current?.click()}
                                        className="flex items-center gap-2 px-4 py-3 bg-gray-100 hover:bg-gray-200 font-bold rounded-xl transition-colors"
                                    >
                                        <Upload className="w-5 h-5" /> Seleccionar archivos
                                    </button>
                                </div>
                                {previews.length > 0 && (
                                    <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-3">
                                        {previews.map((url, idx) => (
                                            <div key={idx} className="relative aspect-video rounded-xl overflow-hidden bg-gray-100 border">
                                                {isPostVideoFile(files[idx]) ? (
                                                    <video src={url} className="w-full h-full object-cover" muted />
                                                ) : (
                                                    <img src={url} alt="" className="w-full h-full object-cover" />
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const newFiles = [...files];
                                                        const newPreviews = [...previews];
                                                        if (newPreviews[idx].startsWith('blob:')) {
                                                            URL.revokeObjectURL(newPreviews[idx]);
                                                        }
                                                        newFiles.splice(idx, 1);
                                                        newPreviews.splice(idx, 1);
                                                        setFiles(newFiles);
                                                        setPreviews(newPreviews);
                                                    }}
                                                    className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 text-white flex items-center justify-center hover:bg-black/80 transition-colors"
                                                >
                                                    <X className="w-3.5 h-3.5" />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="relative">
                                <div className="absolute inset-0 flex items-center" aria-hidden="true">
                                    <div className="w-full border-t border-gray-300" />
                                </div>
                                <div className="relative flex justify-center">
                                    <span className="bg-white px-2 text-sm text-gray-500 font-bold">O</span>
                                </div>
                            </div>

                            {/* Link de YouTube */}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1 flex items-center gap-2">
                                    <Youtube className="w-4 h-4 text-red-500" /> Link de YouTube
                                </label>
                                <input
                                    type="url"
                                    value={youtubeUrl}
                                    onChange={(e) => setYoutubeUrl(e.target.value)}
                                    placeholder="https://youtube.com/watch?v=..."
                                    className="w-full px-4 py-2 border rounded-xl"
                                />
                            </div>

                            {/* Fake Reactions */}
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">
                                    Corazones iniciales (opcional)
                                </label>
                                <input
                                    type="number"
                                    min="0"
                                    value={fakeReactions}
                                    onChange={(e) => setFakeReactions(e.target.value)}
                                    placeholder="Ej. 500"
                                    className="w-full px-4 py-2 border rounded-xl"
                                />
                            </div>

                            {/* Submit */}
                            <div className="pt-4">
                                <button
                                    type="button"
                                    onClick={() => void handlePublishPost()}
                                    disabled={posting}
                                    className="w-full min-h-[52px] flex justify-center items-center gap-2 bg-[var(--admin-p)] hover:bg-[var(--admin-p-dark)] text-white font-bold py-3 px-4 rounded-xl transition-colors disabled:opacity-70 disabled:cursor-wait"
                                >
                                    {posting ? (
                                        <>
                                            <Loader2 className="w-5 h-5 animate-spin shrink-0" aria-hidden />
                                            <span>Publicando…</span>
                                        </>
                                    ) : (
                                        'Publicar post ahora'
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}


