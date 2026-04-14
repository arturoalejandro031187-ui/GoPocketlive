'use client';

import { useState, useEffect, useCallback } from 'react';
import { Copy, Check, RefreshCw, Eye, EyeOff, Monitor, Wifi, AlertTriangle, Settings, Key } from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// OBS Panel — RTMP URL, Stream Key, and connection status for OBS Studio
// ═══════════════════════════════════════════════════════════════════════════════

interface OBSPanelProps {
    sessionId: string;
    authToken: string;
    onInitialize?: () => Promise<void>;
    isInitializing?: boolean;
    theme?: 'dark' | 'light';
}

export function OBSPanel({ sessionId, authToken, onInitialize, isInitializing, theme = 'dark' }: OBSPanelProps) {
    const [rtmpUrl, setRtmpUrl] = useState('');
    const [streamKey, setStreamKey] = useState('');
    const [hlsUrl, setHlsUrl] = useState('');
    const [showKey, setShowKey] = useState(false);
    const [copied, setCopied] = useState<'url' | 'key' | null>(null);
    const [loading, setLoading] = useState(false);
    const [regenerating, setRegenerating] = useState(false);
    const [error, setError] = useState('');
    const [obsStatus, setObsStatus] = useState<'disconnected' | 'connecting' | 'live'>('disconnected');

    const L = theme === 'light';

    // Fetch ingress credentials
    const fetchCredentials = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const res = await fetch('/api/ingress', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    authorization: `Bearer ${authToken}`,
                },
                body: JSON.stringify({ session_id: sessionId }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Error creando ingress');
            setRtmpUrl(data.rtmp_url);
            setStreamKey(data.stream_key);
            setHlsUrl(data.hls_url || '');
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [sessionId, authToken]);

    useEffect(() => {
        if (sessionId && authToken) fetchCredentials();
    }, [sessionId, authToken, fetchCredentials]);

    // Poll status — checks if MediaMTX HLS is receiving segments
    useEffect(() => {
        if (!hlsUrl || sessionId === '') return;

        let interval: ReturnType<typeof setInterval>;
        const checkStatus = async () => {
            try {
                const res = await fetch(hlsUrl, { method: 'HEAD', cache: 'no-store' });
                if (res.ok) {
                    setObsStatus('live');
                } else {
                    setObsStatus('disconnected');
                }
            } catch {
                setObsStatus('disconnected');
            }
        };

        checkStatus();
        interval = setInterval(checkStatus, 5000);
        return () => clearInterval(interval);
    }, [hlsUrl, sessionId]);

    const copyToClipboard = async (text: string, type: 'url' | 'key') => {
        try {
            await navigator.clipboard.writeText(text);
            setCopied(type);
            setTimeout(() => setCopied(null), 2000);
        } catch {
            /* ignore */
        }
    };

    const regenerateKey = async () => {
        if (!confirm('¿Regenerar la Stream Key? OBS perderá la conexión actual.')) return;
        setRegenerating(true);
        await fetchCredentials();
        setRegenerating(false);
    };

    const CopyField = ({ label, value, type, hidden = false }: {
        label: string; value: string; type: 'url' | 'key'; hidden?: boolean;
    }) => (
        <div className="space-y-1.5">
            <label className={`text-[10px] font-bold uppercase tracking-wider ${L ? 'text-gray-500' : 'text-gray-400'}`}>{label}</label>
            <div className="flex gap-2">
                <div
                    className={`flex-1 rounded-lg px-3 py-2.5 flex items-center overflow-hidden border ${
                        L ? 'bg-gray-50 border-gray-200' : 'bg-gray-800 border-white/5'
                    }`}
                >
                    <code className={`text-xs font-mono truncate flex-1 ${L ? 'text-gray-900' : 'text-white'}`}>
                        {hidden && !showKey ? '•'.repeat(Math.min(30, value.length)) : value}
                    </code>
                    {hidden && (
                        <button
                            type="button"
                            onClick={() => setShowKey(!showKey)}
                            className={`ml-2 ${L ? 'text-gray-500 hover:text-gray-800' : 'text-gray-500 hover:text-white'}`}
                        >
                            {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                        </button>
                    )}
                </div>
                <button
                    type="button"
                    onClick={() => copyToClipboard(value, type)}
                    className={`flex-shrink-0 px-3 rounded-lg text-xs font-bold transition-all ${
                        copied === type
                            ? 'bg-emerald-600 text-white'
                            : L
                              ? 'bg-gray-100 text-gray-700 border border-gray-200 hover:bg-gray-200'
                              : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                >
                    {copied === type ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                </button>
            </div>
        </div>
    );

    if (!sessionId) {
        return (
            <div
                className={`rounded-xl p-6 text-center space-y-4 border ${
                    L ? 'bg-purple-50 border-purple-200' : 'bg-purple-500/10 border-purple-500/30'
                }`}
            >
                <div
                    className={`w-12 h-12 rounded-full flex items-center justify-center mx-auto ${
                        L ? 'bg-purple-100' : 'bg-purple-500/20'
                    }`}
                >
                    <Key className={`w-6 h-6 ${L ? 'text-purple-600' : 'text-purple-400'}`} />
                </div>
                <div className="space-y-1">
                    <p className={`text-sm font-bold ${L ? 'text-gray-900' : 'text-white'}`}>¿Transmitir con OBS?</p>
                    <p className={`text-xs px-2 ${L ? 'text-gray-600' : 'text-gray-400'}`}>
                        Genera una clave de transmisión instantánea para tu sesión actual.
                    </p>
                </div>
                <button
                    type="button"
                    onClick={onInitialize}
                    disabled={isInitializing}
                    className="w-full py-3 bg-purple-600 hover:bg-purple-500 text-white rounded-xl text-xs font-bold transition-all active:scale-95 disabled:opacity-50"
                >
                    {isInitializing ? (
                        <div className="flex items-center justify-center gap-2">
                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                            Generando...
                        </div>
                    ) : (
                        'Generar Clave de Transmisión'
                    )}
                </button>
            </div>
        );
    }

    if (loading) {
        return (
            <div
                className={`rounded-xl p-6 flex flex-col items-center gap-3 border ${
                    L ? 'bg-white border-gray-200 shadow-sm' : 'bg-white/5 border-white/10'
                }`}
            >
                <div className="w-8 h-8 border-2 border-purple-500 border-t-transparent rounded-full animate-spin" />
                <span className={`text-sm ${L ? 'text-gray-600' : 'text-gray-400'}`}>Generando credenciales RTMP...</span>
            </div>
        );
    }

    if (error) {
        return (
            <div
                className={`rounded-xl p-4 space-y-3 border ${
                    L ? 'bg-red-50 border-red-200' : 'bg-red-500/10 border-red-500/30'
                }`}
            >
                <div className={`flex items-center gap-2 ${L ? 'text-red-700' : 'text-red-400'}`}>
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-sm font-bold">Error de Ingress</span>
                </div>
                <p className={`text-xs ${L ? 'text-red-800' : 'text-red-300'}`}>{error}</p>
                <button type="button" onClick={fetchCredentials} className={`text-xs font-bold ${L ? 'text-red-700 hover:text-red-900' : 'text-red-400 hover:text-red-300'}`}>
                    Reintentar
                </button>
            </div>
        );
    }

    const card = L ? 'bg-white border border-gray-200 shadow-sm' : 'bg-white/5 border border-white/10';
    const title = L ? 'text-gray-900' : 'text-white';
    const sub = L ? 'text-gray-500' : 'text-gray-400';
    const strongList = L ? 'text-gray-900' : 'text-white';

    return (
        <div className="space-y-4">
            <div className={`rounded-xl p-3 ${card}`}>
                <div className="flex items-center gap-3">
                    <Monitor className={`w-5 h-5 ${L ? 'text-purple-600' : 'text-purple-400'}`} />
                    <div className="flex-1 min-w-0">
                        <p className={`text-sm font-bold ${title}`}>Software Externo (OBS Studio)</p>
                        <p className={`text-[10px] ${sub}`}>Transmite desde OBS, Streamlabs, XSplit u otro</p>
                    </div>
                    <div
                        className={`flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-1 rounded-full shrink-0 ${
                            obsStatus === 'live'
                                ? L
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-emerald-500/20 text-emerald-400'
                                : obsStatus === 'connecting'
                                  ? L
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-yellow-500/20 text-yellow-400'
                                  : L
                                    ? 'bg-gray-100 text-gray-600'
                                    : 'bg-gray-700 text-gray-400'
                        }`}
                    >
                        <div
                            className={`w-1.5 h-1.5 rounded-full ${
                                obsStatus === 'live'
                                    ? 'bg-emerald-500 animate-pulse'
                                    : obsStatus === 'connecting'
                                      ? 'bg-yellow-500 animate-pulse'
                                      : L
                                        ? 'bg-gray-400'
                                        : 'bg-gray-500'
                            }`}
                        />
                        {obsStatus === 'live' ? 'Conectado' : obsStatus === 'connecting' ? 'Conectando...' : 'Desconectado'}
                    </div>
                </div>
            </div>

            <div className={`rounded-xl p-4 space-y-4 ${card}`}>
                <h4 className={`text-xs font-bold flex items-center gap-2 ${title}`}>
                    <Wifi className={`w-3.5 h-3.5 ${L ? 'text-purple-600' : 'text-purple-400'}`} /> Configuración en OBS
                </h4>

                <CopyField label="URL del Servidor" value={rtmpUrl} type="url" />
                <CopyField label="Stream Key (Llave de Transmisión)" value={streamKey} type="key" hidden />

                <button
                    type="button"
                    onClick={regenerateKey}
                    disabled={regenerating}
                    className={`flex items-center gap-2 text-xs font-bold disabled:opacity-50 ${
                        L ? 'text-amber-700 hover:text-amber-900' : 'text-amber-400 hover:text-amber-300'
                    }`}
                >
                    <RefreshCw className={`w-3.5 h-3.5 ${regenerating ? 'animate-spin' : ''}`} />
                    Regenerar Stream Key
                </button>
            </div>

            <div
                className={`rounded-xl p-4 space-y-3 border ${
                    L ? 'bg-purple-50/80 border-purple-100' : 'bg-purple-500/10 border-purple-500/20'
                }`}
            >
                <h4 className={`text-xs font-bold flex items-center gap-2 ${title}`}>
                    <Settings className={`w-3.5 h-3.5 ${L ? 'text-purple-600' : 'text-purple-400'}`} /> Ajustes recomendados (HD+)
                </h4>
                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <p className={`text-[9px] font-bold uppercase ${sub}`}>Bitrate Video</p>
                        <p className={`text-[11px] font-mono ${title}`}>5000 Kbps (CBR)</p>
                    </div>
                    <div className="space-y-1">
                        <p className={`text-[9px] font-bold uppercase ${sub}`}>Resolución</p>
                        <p className={`text-[11px] font-mono ${title}`}>1920x1080 (30 FPS)</p>
                    </div>
                    <div className="space-y-1">
                        <p className={`text-[9px] font-bold uppercase ${sub}`}>Keyframes</p>
                        <p className={`text-[11px] font-mono ${title}`}>2 segundos</p>
                    </div>
                    <div className="space-y-1">
                        <p className={`text-[9px] font-bold uppercase ${sub}`}>Perfil x264</p>
                        <p className={`text-[11px] font-mono ${title}`}>high / zerolatency</p>
                    </div>
                </div>
            </div>

            <div className={`rounded-xl p-4 space-y-2 ${card}`}>
                <h4 className={`text-xs font-bold ${title}`}>📋 Configuración rápida</h4>
                <ol className={`text-[11px] space-y-1.5 list-decimal list-inside ${sub}`}>
                    <li>
                        Abre <strong className={strongList}>OBS Studio</strong> → Ajustes → Transmisión
                    </li>
                    <li>
                        Selecciona <strong className={strongList}>&quot;Personalizado&quot;</strong> como servicio
                    </li>
                    <li>
                        Pega la <strong className={strongList}>URL del servidor</strong> y la <strong className={strongList}>Stream Key</strong>
                    </li>
                    <li>
                        En Salida → Emisión: Usa <strong className={strongList}>5000 Kbps</strong> de Bitrate
                    </li>
                    <li>
                        Click en <strong className={strongList}>&quot;Iniciar transmisión&quot;</strong>
                    </li>
                </ol>
            </div>
        </div>
    );
}
