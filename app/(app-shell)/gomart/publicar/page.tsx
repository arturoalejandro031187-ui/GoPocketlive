'use client';

import { FormEvent, Suspense, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { supabase } from '@/lib/supabase/client';
import { Upload, Image as ImageIcon } from 'lucide-react';
import type { GomartListing } from '@/lib/gomart/client';
import { logClientUiIssue } from '@/lib/analytics/logClientUiIssue';

const CATEGORIES = ['electronica', 'hogar', 'moda', 'vehiculos', 'deportes', 'otros'];

async function uploadImage(file: File, token: string) {
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { authorization: `Bearer ${token}` },
        body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.url) throw new Error(data.error || 'Error al subir imagen');
    return String(data.url);
}

async function fetchWithTimeout(input: RequestInfo | URL, init: RequestInit = {}, timeoutMs = 45000): Promise<Response> {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), timeoutMs);
    try {
        return await fetch(input, { ...init, signal: controller.signal });
    } finally {
        window.clearTimeout(timer);
    }
}

function PublicarGoMartForm() {
    const searchParams = useSearchParams();
    const editId = (searchParams.get('edit') || '').trim();

    const [title, setTitle] = useState('');
    const [description, setDescription] = useState('');
    const [category, setCategory] = useState('');
    const [condition, setCondition] = useState<'nuevo' | 'usado'>('usado');
    const [isFree, setIsFree] = useState(false);
    const [price, setPrice] = useState('');
    const [remotePhotos, setRemotePhotos] = useState<string[]>([]);
    const [newFiles, setNewFiles] = useState<File[]>([]);
    const [newBlobUrls, setNewBlobUrls] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [msg, setMsg] = useState('');
    const [loadEdit, setLoadEdit] = useState(false);

    const remainingSlots = useMemo(() => Math.max(0, 6 - remotePhotos.length - newFiles.length), [remotePhotos.length, newFiles.length]);

    useEffect(() => {
        if (!editId) {
            setRemotePhotos([]);
            setLoadEdit(false);
            return;
        }
        setLoadEdit(true);
        setMsg('');
        void (async () => {
            try {
                const { data } = await supabase.auth.getSession();
                const token = data.session?.access_token;
                if (!token) throw new Error('Inicia sesion para editar.');
                const res = await fetchWithTimeout(`/api/gomart/listings/${editId}`, {
                    headers: { authorization: `Bearer ${token}` },
                    cache: 'no-store',
                });
                const j = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(typeof j.error === 'string' ? j.error : 'No se pudo cargar el anuncio.');
                const row = (j as { listing?: GomartListing }).listing;
                if (!row) throw new Error('Anuncio no encontrado.');
                if (row.status === 'deleted') throw new Error('Este anuncio fue eliminado. No se puede editar.');
                setTitle(row.title || '');
                setDescription(row.description || '');
                setCategory(row.category || '');
                setCondition(row.condition === 'nuevo' ? 'nuevo' : 'usado');
                setIsFree(Boolean(row.is_free));
                setPrice(row.is_free ? '' : String(row.price_mxn ?? ''));
                setRemotePhotos(Array.isArray(row.photos) ? row.photos.filter((u) => typeof u === 'string' && /^https?:\/\//i.test(u)) : []);
                setNewFiles([]);
                setNewBlobUrls([]);
            } catch (e) {
                logClientUiIssue({ eventType: 'ui_gomart_edit_load_error' });
                setMsg(e instanceof Error ? e.message : 'Error al cargar.');
            } finally {
                setLoadEdit(false);
            }
        })();
    }, [editId]);

    useEffect(() => {
        const urls = newFiles.map((f) => URL.createObjectURL(f));
        setNewBlobUrls(urls);
        return () => {
            for (const u of urls) URL.revokeObjectURL(u);
        };
    }, [newFiles]);

    function removeRemote(url: string) {
        setRemotePhotos((prev) => prev.filter((u) => u !== url));
    }

    function removeNewAt(index: number) {
        setNewFiles((prev) => prev.filter((_, i) => i !== index));
    }

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        setMsg('');
        setSaving(true);
        try {
            const { data } = await supabase.auth.getSession();
            const token = data.session?.access_token;
            if (!token) throw new Error('Inicia sesion para publicar.');
            const uploaded: string[] = [];
            for (const f of newFiles.slice(0, 6)) {
                uploaded.push(await uploadImage(f, token));
            }
            const photos = [...remotePhotos, ...uploaded].slice(0, 6);
            if (photos.length === 0) throw new Error('Debes tener al menos una foto.');

            if (editId) {
                const res = await fetchWithTimeout(`/api/gomart/listings/${editId}`, {
                    method: 'PATCH',
                    headers: {
                        'content-type': 'application/json',
                        authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        title,
                        description,
                        category,
                        condition,
                        is_free: isFree,
                        price: isFree ? 0 : price,
                        photos,
                    }),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.error || 'No se pudo guardar.');
                window.location.href = `/gomart/${editId}`;
            } else {
                const res = await fetchWithTimeout('/api/gomart/listings', {
                    method: 'POST',
                    headers: {
                        'content-type': 'application/json',
                        authorization: `Bearer ${token}`,
                    },
                    body: JSON.stringify({
                        title,
                        description,
                        category,
                        condition,
                        is_free: isFree,
                        price: isFree ? 0 : price,
                        photos,
                    }),
                });
                const json = await res.json().catch(() => ({}));
                if (!res.ok) throw new Error(json.error || 'No se pudo publicar.');
                window.location.href = `/gomart/${json.id}`;
            }
        } catch (err) {
            logClientUiIssue({ eventType: 'ui_gomart_publish_save_error' });
            setMsg(err instanceof Error ? err.message : 'No se pudo guardar.');
            setSaving(false);
        }
    }

    return (
        <div className="mx-auto max-w-3xl px-4 py-6">
            <div className="mb-2 flex flex-wrap items-center gap-3">
                <h1 className="text-3xl font-black text-gray-900">{editId ? 'Editar anuncio' : 'Publicar en GoMart'}</h1>
                {editId ? (
                    <Link href={`/gomart/${editId}`} className="text-sm font-semibold gom-accent-link underline">
                        Ver anuncio
                    </Link>
                ) : null}
            </div>
            <p className="mt-1 text-sm text-gray-600">
                {editId ? 'Actualiza texto, precio o fotos y guarda los cambios.' : 'Sube hasta 6 fotos, pon precio o gratis y publica tu anuncio.'}
            </p>

            {loadEdit ? <p className="mt-4 text-sm text-gray-500">Cargando anuncio…</p> : null}

            <form onSubmit={onSubmit} className="mt-5 space-y-4 rounded-2xl border border-gray-200 bg-white p-4">
                <div>
                    <label className="mb-1 block text-xs font-bold text-gray-600">Titulo</label>
                    <input
                        value={title}
                        onChange={(e) => setTitle(e.target.value)}
                        required
                        minLength={4}
                        maxLength={120}
                        disabled={loadEdit}
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
                    />
                </div>
                <div>
                    <label className="mb-1 block text-xs font-bold text-gray-600">Descripcion</label>
                    <textarea
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        required
                        minLength={10}
                        maxLength={4000}
                        rows={5}
                        disabled={loadEdit}
                        className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
                    />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Categoria</label>
                        <select
                            value={category}
                            onChange={(e) => setCategory(e.target.value)}
                            required
                            disabled={loadEdit}
                            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
                        >
                            <option value="">Selecciona categoria</option>
                            {CATEGORIES.map((c) => (
                                <option key={c} value={c}>
                                    {c}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-bold text-gray-600">Estado</label>
                        <select
                            value={condition}
                            onChange={(e) => setCondition(e.target.value as 'nuevo' | 'usado')}
                            disabled={loadEdit}
                            className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
                        >
                            <option value="nuevo">Nuevo</option>
                            <option value="usado">Usado</option>
                        </select>
                    </div>
                </div>

                <div className="rounded-xl border border-gray-300 p-3">
                    <label className="inline-flex items-center gap-2 text-sm font-semibold text-gray-700">
                        <input type="checkbox" checked={isFree} onChange={(e) => setIsFree(e.target.checked)} disabled={loadEdit} />
                        Marcar como Gratis
                    </label>
                    {!isFree ? (
                        <div className="mt-2">
                            <label className="mb-1 block text-xs font-bold text-gray-600">Precio (MXN)</label>
                            <input
                                value={price}
                                onChange={(e) => setPrice(e.target.value)}
                                type="number"
                                min="0"
                                step="0.01"
                                required={!isFree}
                                disabled={loadEdit}
                                className="w-full rounded-xl border border-gray-300 px-3 py-2 text-sm disabled:opacity-50"
                            />
                        </div>
                    ) : null}
                </div>

                <div>
                    <label className="mb-1 block text-xs font-bold text-gray-600">Fotos (maximo 6)</label>
                    <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed gom-accent-border gom-accent-bg-soft px-4 py-5 text-sm font-semibold gom-accent-text">
                        <Upload className="h-4 w-4" />
                        Subir fotos ({remainingSlots} restantes)
                        <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={loadEdit || remainingSlots <= 0}
                            className="hidden"
                            onChange={(e) => {
                                const picked = Array.from(e.target.files || []);
                                setNewFiles((prev) => {
                                    const cap = 6 - remotePhotos.length;
                                    return [...prev, ...picked].slice(0, cap);
                                });
                                e.target.value = '';
                            }}
                        />
                    </label>
                    <div className="mt-2 grid grid-cols-3 gap-2 sm:grid-cols-6">
                        {remotePhotos.map((u, idx) => (
                            <div key={`r-${u}-${idx}`} className="relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                <img src={u} alt={`foto-${idx + 1}`} className="h-full w-full object-cover" />
                                <button
                                    type="button"
                                    onClick={() => removeRemote(u)}
                                    className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-black/80"
                                >
                                    Quitar
                                </button>
                            </div>
                        ))}
                        {newBlobUrls.map((u, idx) => (
                            <div key={`n-${u}-${idx}`} className="relative aspect-square overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                <img src={u} alt={`nueva-${idx + 1}`} className="h-full w-full object-cover" />
                                <button
                                    type="button"
                                    onClick={() => removeNewAt(idx)}
                                    className="absolute right-1 top-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[10px] font-bold text-white hover:bg-black/80"
                                >
                                    Quitar
                                </button>
                            </div>
                        ))}
                        {remotePhotos.length + newBlobUrls.length === 0 ? (
                            <div className="col-span-full inline-flex items-center gap-1 text-xs text-gray-500">
                                <ImageIcon className="h-3.5 w-3.5" />
                                Agrega al menos 1 foto.
                            </div>
                        ) : null}
                    </div>
                </div>

                {msg ? <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-700">{msg}</div> : null}

                <button
                    type="submit"
                    disabled={saving || loadEdit}
                    className="w-full rounded-xl gom-accent-bg px-4 py-3 text-sm font-bold disabled:opacity-60"
                >
                    {saving ? 'Guardando...' : editId ? 'Guardar cambios' : 'Publicar anuncio'}
                </button>
                <p className="text-xs text-gray-500">Para publicar necesitas direccion completa en tu perfil (calle, numero, ciudad y estado).</p>
            </form>
        </div>
    );
}

export default function PublicarGoMartPage() {
    return (
        <Suspense fallback={<div className="mx-auto max-w-3xl px-4 py-10 text-center text-gray-500">Cargando…</div>}>
            <PublicarGoMartForm />
        </Suspense>
    );
}
