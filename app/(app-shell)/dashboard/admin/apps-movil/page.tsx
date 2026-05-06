'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { supabase } from '@/lib/supabase/client';
import { Smartphone, Upload, Loader2, Trash2, ExternalLink, Info, AlertTriangle } from 'lucide-react';
import { AdminCollapsibleMenu } from '@/components/admin/AdminCollapsibleMenu';
import { usePlatformAdminMenuAccess } from '@/lib/hooks/useIsLiveAppAdmin';

type Release = {
    id: string;
    version_name: string;
    version_code: number;
    public_url: string;
    file_size_bytes: number | null;
    release_notes: string | null;
    is_latest: boolean;
    created_at: string;
};

function formatBytes(n: number | null): string {
    if (n == null || !Number.isFinite(n)) return '—';
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

export default function AdminAppsMovilPage() {
    const [userId, setUserId] = useState<string | null>(null);
    const { loading: accessLoading, gate } = usePlatformAdminMenuAccess(userId);
    const navGateProp = useMemo(() => {
        if (accessLoading && Boolean(gate?.hasFullPlatformAdmin)) return undefined;
        return gate ?? null;
    }, [accessLoading, gate]);

    const [token, setToken] = useState<string | null>(null);
    const [releases, setReleases] = useState<Release[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [versionName, setVersionName] = useState('');
    const [versionCode, setVersionCode] = useState('');
    const [releaseNotes, setReleaseNotes] = useState('');
    const [file, setFile] = useState<File | null>(null);
    const [uploading, setUploading] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);
    const fileRef = useRef<HTMLInputElement>(null);

    /** Versión mínima obligatoria (clientes con código menor deben actualizar). */
    const [minVersionInput, setMinVersionInput] = useState('');
    const [savingMin, setSavingMin] = useState(false);

    useEffect(() => {
        supabase.auth.getSession().then(({ data }) => {
            setToken(data.session?.access_token ?? null);
            setUserId(data.session?.user?.id ?? null);
        });
    }, []);

    const load = async () => {
        if (!token) return;
        setLoading(true);
        setError(null);
        try {
            const res = await fetch('/api/admin/mobile-apps', {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al cargar');
            setReleases(data.releases || []);
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Error');
        } finally {
            setLoading(false);
        }
    };

    const loadSettings = async () => {
        if (!token) return;
        try {
            const res = await fetch('/api/admin/mobile-apps/settings', {
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (!res.ok) return;
            if (data.minimum_version_code != null && Number.isFinite(Number(data.minimum_version_code))) {
                setMinVersionInput(String(data.minimum_version_code));
            } else {
                setMinVersionInput('');
            }
        } catch {
            /* silencioso */
        }
    };

    useEffect(() => {
        if (token) {
            void load();
            void loadSettings();
        }
    }, [token]);

    const handleSaveMinVersion = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token) return;
        const trimmed = minVersionInput.trim();
        let minimum_version_code: number | null = null;
        if (trimmed !== '') {
            const n = parseInt(trimmed, 10);
            if (!Number.isFinite(n) || n < 1) {
                alert('Indica un entero ≥ 1 o deja vacío para no exigir mínimo.');
                return;
            }
            minimum_version_code = n;
        }
        setSavingMin(true);
        try {
            const res = await fetch('/api/admin/mobile-apps/settings', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ minimum_version_code }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al guardar');
            if (data.minimum_version_code != null) setMinVersionInput(String(data.minimum_version_code));
            else setMinVersionInput('');
        } catch (err: unknown) {
            alert(err instanceof Error ? err.message : 'Error');
        } finally {
            setSavingMin(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!token || !file) return;

        const vc = parseInt(versionCode, 10);
        if (!versionName.trim() || !Number.isFinite(vc) || vc < 1) {
            alert('Indica nombre de versión y un version_code entero (≥ 1).');
            return;
        }
        if (!file.name.toLowerCase().endsWith('.apk')) {
            alert('Solo archivos .apk');
            return;
        }

        setUploading(true);
        setError(null);
        try {
            const presignRes = await fetch('/api/admin/mobile-apps/presign', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({ filename: file.name, sizeBytes: file.size }),
            });
            const presignData = await presignRes.json();
            if (!presignRes.ok) throw new Error(presignData.error || 'No se pudo preparar la subida');

            const putRes = await fetch(presignData.uploadUrl, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/vnd.android.package-archive' },
                body: file,
            });
            if (!putRes.ok) throw new Error('Error al subir el archivo a almacenamiento');

            const completeRes = await fetch('/api/admin/mobile-apps/complete', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    key: presignData.key,
                    version_name: versionName.trim(),
                    version_code: vc,
                    file_size_bytes: file.size,
                    release_notes: releaseNotes.trim() || null,
                }),
            });
            const completeData = await completeRes.json();
            if (!completeRes.ok) throw new Error(completeData.error || 'Error al registrar la versión');

            setVersionName('');
            setVersionCode('');
            setReleaseNotes('');
            setFile(null);
            if (fileRef.current) fileRef.current.value = '';
            await load();
        } catch (e: unknown) {
            setError(e instanceof Error ? e.message : 'Error');
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!token) return;
        if (!confirm('¿Eliminar esta versión y el archivo en la nube?')) return;
        setDeleting(id);
        try {
            const res = await fetch(`/api/admin/mobile-apps/${id}`, {
                method: 'DELETE',
                headers: { authorization: `Bearer ${token}` },
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error al eliminar');
            await load();
        } catch (e: unknown) {
            alert(e instanceof Error ? e.message : 'Error');
        } finally {
            setDeleting(null);
        }
    };

    return (
        <div className="p-6 max-w-4xl space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <Smartphone className="w-7 h-7 adm-icon" />
                    Apps móvil (Android)
                </h1>
                <p className="text-sm text-gray-600 mt-2 leading-relaxed">
                    Sube el APK a almacenamiento seguro (R2). Los usuarios pueden descargarlo desde la Tienda de emojis y
                    la app móvil puede consultar la última versión para ofrecer actualizaciones.
                </p>
            </div>

            <AdminCollapsibleMenu className="shadow-sm" buttonClassName="py-3 px-4" navGate={navGateProp} />

            <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950 flex gap-3">
                <Info className="w-5 h-5 shrink-0 text-amber-700 mt-0.5" />
                <div>
                    <p className="font-semibold">Requisitos</p>
                    <ul className="list-disc pl-4 mt-1 space-y-0.5 text-amber-900/90">
                        <li>
                            Variables R2 en el servidor: <code className="text-xs bg-white/60 px-1 rounded">R2_*</code> y{' '}
                            <code className="text-xs bg-white/60 px-1 rounded">R2_PUBLIC_URL</code>.
                        </li>
                        <li>
                            Tabla <code className="text-xs bg-white/60 px-1 rounded">mobile_app_releases</code> aplicada en
                            Supabase (migraciones del repo).
                        </li>
                        <li>
                            <code className="text-xs bg-white/60 px-1 rounded">version_code</code> debe coincidir con el
                            entero del manifiesto Android (incremental para actualizaciones).
                        </li>
                        <li>
                            La app debe consultar{' '}
                            <code className="text-xs bg-white/60 px-1 rounded">GET /api/mobile-app/android?installed_version_code=…</code>{' '}
                            y mostrar diálogo si el JSON indica actualización obligatoria o disponible.
                        </li>
                    </ul>
                </div>
            </div>

            <form
                onSubmit={handleSaveMinVersion}
                className="rounded-2xl border border-orange-200 bg-orange-50/50 p-5 shadow-sm space-y-3"
            >
                <div className="flex items-start gap-2">
                    <AlertTriangle className="w-5 h-5 text-orange-600 shrink-0 mt-0.5" />
                    <div>
                        <h2 className="text-sm font-extrabold uppercase tracking-widest text-orange-900/80">
                            Actualización obligatoria
                        </h2>
                        <p className="text-sm text-orange-950/80 mt-1">
                            Si defines un <strong>version_code mínimo</strong>, cualquier app instalada con un código
                            menor recibirá <code className="text-xs bg-white/70 px-1 rounded">update_required: true</code>{' '}
                            en el API y debe bloquear el uso hasta actualizar. Déjalo vacío para solo avisar cuando haya una
                            versión nueva (<code className="text-xs bg-white/70 px-1 rounded">update_available</code>).
                        </p>
                    </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1 max-w-xs">
                        <label className="block text-xs font-semibold text-gray-700 mb-1">Versión mínima obligatoria (entero)</label>
                        <input
                            value={minVersionInput}
                            onChange={e => setMinVersionInput(e.target.value.replace(/\D/g, ''))}
                            placeholder="Vacío = no forzar"
                            className="w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm"
                            disabled={savingMin}
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={savingMin || !token}
                        className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 text-white font-semibold px-4 py-2.5 text-sm hover:bg-orange-700 disabled:opacity-50 shrink-0"
                    >
                        {savingMin ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        Guardar política
                    </button>
                </div>
            </form>

            <form
                onSubmit={handleSubmit}
                className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm space-y-4"
            >
                <h2 className="text-sm font-extrabold uppercase tracking-widest text-gray-400">Publicar nueva versión</h2>
                <div className="grid sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">Nombre de versión</label>
                        <input
                            value={versionName}
                            onChange={e => setVersionName(e.target.value)}
                            placeholder="ej. 2.4.0"
                            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                            disabled={uploading}
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-gray-600 mb-1">version_code (entero)</label>
                        <input
                            value={versionCode}
                            onChange={e => setVersionCode(e.target.value.replace(/\D/g, ''))}
                            placeholder="ej. 240"
                            className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm"
                            disabled={uploading}
                        />
                    </div>
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Notas de la versión (opcional)</label>
                    <textarea
                        value={releaseNotes}
                        onChange={e => setReleaseNotes(e.target.value)}
                        rows={3}
                        placeholder="Correcciones y novedades visibles para usuarios..."
                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm resize-y min-h-[72px]"
                        disabled={uploading}
                    />
                </div>
                <div>
                    <label className="block text-xs font-semibold text-gray-600 mb-1">Archivo APK</label>
                    <input
                        ref={fileRef}
                        type="file"
                        accept=".apk,application/vnd.android.package-archive"
                        onChange={e => setFile(e.target.files?.[0] ?? null)}
                        disabled={uploading}
                        className="text-sm"
                    />
                </div>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button
                    type="submit"
                    disabled={uploading || !file || !token}
                    className="inline-flex items-center gap-2 rounded-xl adm-bg-solid font-semibold px-4 py-2.5 text-sm disabled:opacity-50"
                >
                    {uploading ? (
                        <>
                            <Loader2 className="w-4 h-4 animate-spin" /> Subiendo…
                        </>
                    ) : (
                        <>
                            <Upload className="w-4 h-4" /> Subir y publicar
                        </>
                    )}
                </button>
            </form>

            <div className="rounded-2xl border border-gray-200 bg-white shadow-sm overflow-hidden">
                <div className="px-5 py-3 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-sm font-extrabold uppercase tracking-widest text-gray-400">Versiones publicadas</h2>
                    {loading && <Loader2 className="w-4 h-4 animate-spin text-gray-400" />}
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <thead>
                            <tr className="text-left text-gray-500 border-b border-gray-100">
                                <th className="px-5 py-2 font-medium">Versión</th>
                                <th className="px-5 py-2 font-medium">Código</th>
                                <th className="px-5 py-2 font-medium">Tamaño</th>
                                <th className="px-5 py-2 font-medium">Última</th>
                                <th className="px-5 py-2 font-medium">Fecha</th>
                                <th className="px-5 py-2 font-medium w-28" />
                            </tr>
                        </thead>
                        <tbody>
                            {releases.length === 0 && !loading ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-8 text-center text-gray-500">
                                        No hay versiones aún.
                                    </td>
                                </tr>
                            ) : (
                                releases.map(r => (
                                    <tr key={r.id} className="border-b border-gray-50 hover:bg-gray-50/80">
                                        <td className="px-5 py-3 font-medium text-gray-900">{r.version_name}</td>
                                        <td className="px-5 py-3 text-gray-700">{r.version_code}</td>
                                        <td className="px-5 py-3 text-gray-600">{formatBytes(r.file_size_bytes)}</td>
                                        <td className="px-5 py-3">
                                            {r.is_latest ? (
                                                <span className="text-xs font-bold adm-text adm-bg-soft px-2 py-0.5 rounded-full">
                                                    Sí
                                                </span>
                                            ) : (
                                                <span className="text-gray-400">—</span>
                                            )}
                                        </td>
                                        <td className="px-5 py-3 text-gray-500 text-xs">
                                            {new Date(r.created_at).toLocaleString()}
                                        </td>
                                        <td className="px-5 py-3">
                                            <div className="flex items-center gap-2">
                                                <a
                                                    href={r.public_url}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="p-1.5 rounded-lg text-gray-500 hover:bg-gray-100 hover:text-[var(--admin-p-text)]"
                                                    title="Abrir enlace"
                                                >
                                                    <ExternalLink className="w-4 h-4" />
                                                </a>
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(r.id)}
                                                    disabled={deleting === r.id}
                                                    className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 disabled:opacity-50"
                                                    title="Eliminar"
                                                >
                                                    {deleting === r.id ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        <Trash2 className="w-4 h-4" />
                                                    )}
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
