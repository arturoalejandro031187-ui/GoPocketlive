'use client';
import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { Camera, MonitorPlay, QrCode, Plus, X, Copy, Check, Smartphone, Link2, Settings, Video, Wifi, ExternalLink } from 'lucide-react';

/** Solo en transmisión/preview/cámara móvil — no en inicio, mensajes, dashboard ni catálogo /live */
function showCameraObsFab(pathname: string | null | undefined): boolean {
    if (!pathname) return false;
    if (pathname.startsWith('/live/preview')) return true;
    if (pathname.startsWith('/live/camera2')) return true;
    const parts = pathname.split('/').filter(Boolean);
    if (parts[0] === 'live' && parts.length === 2) return true;
    return false;
}

interface ExtraCamera {
    id: string;
    name: string;
    type: 'phone' | 'webcam' | 'obs';
    status: 'disconnected' | 'connecting' | 'connected';
}

export function CameraOBSPanel() {
    const pathname = usePathname();
    const [isOpen, setIsOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<'cameras' | 'obs'>('cameras');
    const [cameras, setCameras] = useState<ExtraCamera[]>([]);
    const [showQR, setShowQR] = useState(false);
    const [copied, setCopied] = useState(false);
    const [obsConnected, setObsConnected] = useState(false);

    // Generate unique session links
    const sessionId = typeof window !== 'undefined' ? window.location.pathname.split('/').pop() || 'session' : 'session';
    /** Documentación: el flujo real usa POST /api/camera-token y ?c= en camera2; el query `session` no es soportado por camera2. */
    const cameraUrl = typeof window !== 'undefined' ? `${window.location.origin}/live/camera2?c=(generar en el live)` : '';
    const rtmpUrl = 'rtmp://live.gopocket.com.mx/stream';
    const streamKey = `gp_live_${sessionId}_${Math.random().toString(36).slice(2, 10)}`;

    const addCamera = (type: ExtraCamera['type']) => {
        const names = { phone: 'Cámara Celular', webcam: 'Webcam', obs: 'OBS Studio' };
        setCameras(prev => [...prev, {
            id: Date.now().toString(),
            name: `${names[type]} ${prev.filter(c => c.type === type).length + 1}`,
            type,
            status: 'connecting',
        }]);
        // Simulate connection
        setTimeout(() => {
            setCameras(prev => prev.map(c => c.status === 'connecting' ? { ...c, status: 'connected' } : c));
        }, 2000);
    };

    const removeCamera = (id: string) => setCameras(prev => prev.filter(c => c.id !== id));

    const copyToClipboard = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const connectOBS = () => {
        setObsConnected(true);
        addCamera('obs');
    };

    if (!showCameraObsFab(pathname)) {
        return null;
    }

    if (!isOpen) {
        return (
            <button onClick={() => setIsOpen(true)}
                className="fixed bottom-4 right-4 z-40 bg-gradient-to-r from-blue-600 to-indigo-600 text-white p-3 rounded-full shadow-lg hover:shadow-xl hover:scale-105 transition-all flex items-center gap-2 group">
                <Camera className="w-5 h-5" />
                <span className="max-w-0 overflow-hidden group-hover:max-w-[200px] transition-all duration-300 whitespace-nowrap text-sm font-medium">
                    Cámaras & OBS
                </span>
                {cameras.filter(c => c.status === 'connected').length > 0 && (
                    <span className="absolute -top-1 -right-1 w-5 h-5 bg-green-500 rounded-full text-[10px] font-bold flex items-center justify-center border-2 border-white">
                        {cameras.filter(c => c.status === 'connected').length}
                    </span>
                )}
            </button>
        );
    }

    return (
        <div className="fixed bottom-4 right-4 z-50 w-96 bg-white rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            {/* Header */}
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-3 flex items-center justify-between">
                <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <Camera className="w-4 h-4" /> Cámaras & OBS
                </h3>
                <button onClick={() => setIsOpen(false)} className="text-white/60 hover:text-white">
                    <X className="w-4 h-4" />
                </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-gray-200">
                <button onClick={() => setActiveTab('cameras')}
                    className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 ${activeTab === 'cameras' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500'}`}>
                    <Smartphone className="w-3.5 h-3.5" /> Cámaras extra
                </button>
                <button onClick={() => setActiveTab('obs')}
                    className={`flex-1 py-2.5 text-xs font-medium flex items-center justify-center gap-1.5 border-b-2 ${activeTab === 'obs' ? 'border-blue-500 text-blue-600' : 'border-transparent text-gray-500'}`}>
                    <MonitorPlay className="w-3.5 h-3.5" /> OBS Studio
                </button>
            </div>

            <div className="p-4 max-h-96 overflow-y-auto">
                {activeTab === 'cameras' ? (
                    <>
                        {/* QR Code Camera */}
                        <div className="bg-blue-50 rounded-xl p-4 mb-4 border border-blue-100">
                            <h4 className="text-sm font-bold text-blue-900 flex items-center gap-2 mb-2">
                                <QrCode className="w-4 h-4" /> Agregar cámara con celular
                            </h4>
                            <p className="text-xs text-blue-700 mb-3">
                                El QR válido se genera <strong>dentro del live</strong> (anfitrión → Herramientas → Cámaras o Estudio → «Cámaras QR»), no desde el dashboard. El enlace de abajo es solo referencia; la app de cámara móvil es <code className="bg-white/80 px-1 rounded">/live/camera2?c=CÓDIGO</code>.
                            </p>

                            {!showQR ? (
                                <button onClick={() => setShowQR(true)}
                                    className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 rounded-lg text-xs flex items-center justify-center gap-2">
                                    <QrCode className="w-4 h-4" /> Generar código QR
                                </button>
                            ) : (
                                <div className="text-center">
                                    {/* QR Code Placeholder — generates a visual QR */}
                                    <div className="w-48 h-48 mx-auto bg-white rounded-xl p-3 border-2 border-blue-200 mb-3">
                                        <div className="w-full h-full relative">
                                            {/* QR Pattern */}
                                            <div className="grid grid-cols-7 gap-[2px] w-full h-full">
                                                {Array.from({ length: 49 }).map((_, i) => {
                                                    const row = Math.floor(i / 7);
                                                    const col = i % 7;
                                                    const isCorner = (row < 3 && col < 3) || (row < 3 && col > 3) || (row > 3 && col < 3);
                                                    const isData = Math.random() > 0.4;
                                                    return (
                                                        <div key={i}
                                                            className={`rounded-sm ${isCorner ? 'bg-blue-900' : isData ? 'bg-gray-900' : 'bg-white'}`}
                                                        />
                                                    );
                                                })}
                                            </div>
                                            <div className="absolute inset-0 flex items-center justify-center">
                                                <div className="w-8 h-8 bg-blue-600 rounded-md flex items-center justify-center">
                                                    <Camera className="w-4 h-4 text-white" />
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Copy Link */}
                                    <div className="flex items-center gap-2 bg-gray-100 rounded-lg px-3 py-2 mb-3">
                                        <Link2 className="w-3.5 h-3.5 text-gray-400 flex-shrink-0" />
                                        <input value={cameraUrl} readOnly className="flex-1 text-[10px] text-gray-600 bg-transparent outline-none truncate" />
                                        <button onClick={() => copyToClipboard(cameraUrl)}
                                            className="text-blue-600 hover:text-blue-700 flex-shrink-0">
                                            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                        </button>
                                    </div>

                                    <div className="flex gap-2">
                                        <button onClick={() => { addCamera('phone'); setShowQR(false); }}
                                            className="flex-1 bg-green-600 hover:bg-green-700 text-white font-bold py-2 rounded-lg text-xs">
                                            ✓ Cámara conectada
                                        </button>
                                        <button onClick={() => setShowQR(false)}
                                            className="bg-gray-100 text-gray-600 font-bold px-3 py-2 rounded-lg text-xs">
                                            Cerrar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Connected Cameras */}
                        <div className="flex items-center justify-between mb-2">
                            <h4 className="text-xs font-bold text-gray-500 uppercase">Cámaras conectadas ({cameras.length})</h4>
                        </div>

                        {cameras.length > 0 ? (
                            <div className="space-y-2">
                                {cameras.map(cam => (
                                    <div key={cam.id} className="flex items-center gap-3 bg-gray-50 rounded-xl p-3 border border-gray-200">
                                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${cam.status === 'connected' ? 'bg-green-100' : cam.status === 'connecting' ? 'bg-yellow-100' : 'bg-gray-200'}`}>
                                            {cam.type === 'phone' ? <Smartphone className={`w-4 h-4 ${cam.status === 'connected' ? 'text-green-600' : 'text-yellow-600'}`} /> :
                                                cam.type === 'obs' ? <MonitorPlay className="w-4 h-4 text-green-600" /> :
                                                    <Video className="w-4 h-4 text-green-600" />}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-semibold text-gray-900">{cam.name}</p>
                                            <p className={`text-[10px] font-medium ${cam.status === 'connected' ? 'text-green-600' : cam.status === 'connecting' ? 'text-yellow-600' : 'text-gray-400'}`}>
                                                {cam.status === 'connected' ? '● Conectada' : cam.status === 'connecting' ? '○ Conectando...' : '○ Desconectada'}
                                            </p>
                                        </div>
                                        <button onClick={() => removeCamera(cam.id)} className="text-gray-400 hover:text-red-500">
                                            <X className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-gray-400 text-center py-3">No hay cámaras conectadas</p>
                        )}
                    </>
                ) : (
                    <>
                        {/* OBS Connection */}
                        <div className="rounded-xl border border-gray-200 overflow-hidden mb-4">
                            <div className="bg-gray-900 p-4">
                                <div className="flex items-center gap-2 mb-3">
                                    <MonitorPlay className="w-5 h-5 text-white" />
                                    <h4 className="text-sm font-bold text-white">Conexión OBS Studio</h4>
                                    {obsConnected && <span className="text-[10px] bg-green-500 text-white font-bold px-1.5 py-0.5 rounded">CONECTADO</span>}
                                </div>

                                {/* RTMP URL */}
                                <div className="mb-3">
                                    <label className="text-[10px] text-gray-400 uppercase font-bold mb-1 block">Servidor RTMP</label>
                                    <div className="flex items-center gap-2 bg-gray-800 rounded-lg px-3 py-2">
                                        <code className="flex-1 text-xs text-green-400 font-mono truncate">{rtmpUrl}</code>
                                        <button onClick={() => copyToClipboard(rtmpUrl)} className="text-gray-400 hover:text-white flex-shrink-0">
                                            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                                        </button>
                                    </div>
                                </div>

                                {/* Stream Key */}
                                <div className="mb-3">
                                    <label className="text-[10px] text-gray-400 uppercase font-bold mb-1 block">Clave de transmisión</label>
                                    <div className="flex items-center gap-2 bg-gray-800 rounded-lg px-3 py-2">
                                        <code className="flex-1 text-xs text-yellow-400 font-mono truncate">{streamKey}</code>
                                        <button onClick={() => copyToClipboard(streamKey)} className="text-gray-400 hover:text-white flex-shrink-0">
                                            {copied ? <Check className="w-3.5 h-3.5 text-green-400" /> : <Copy className="w-3.5 h-3.5" />}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Steps */}
                        <div className="bg-gray-50 rounded-xl p-4 border border-gray-200 mb-4">
                            <h4 className="text-xs font-bold text-gray-700 mb-3">Cómo conectar OBS:</h4>
                            <ol className="space-y-2">
                                {[
                                    'Abre OBS Studio en tu computadora',
                                    'Ve a Ajustes → Emisión (Stream)',
                                    'Selecciona "Personalizado" en Servicio',
                                    'Pega el servidor RTMP y la clave',
                                    'Haz clic en "Iniciar transmisión"',
                                ].map((step, i) => (
                                    <li key={i} className="flex items-start gap-2">
                                        <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-600 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                                        <span className="text-xs text-gray-600">{step}</span>
                                    </li>
                                ))}
                            </ol>
                        </div>

                        {!obsConnected ? (
                            <button onClick={connectOBS}
                                className="w-full bg-gray-900 hover:bg-gray-800 text-white font-bold py-2.5 rounded-lg text-xs flex items-center justify-center gap-2">
                                <Wifi className="w-4 h-4" /> Conectar OBS
                            </button>
                        ) : (
                            <div className="bg-green-50 rounded-xl p-3 border border-green-200 text-center">
                                <p className="text-xs text-green-700 font-medium flex items-center justify-center gap-1">
                                    <Check className="w-3.5 h-3.5" /> OBS conectado y transmitiendo
                                </p>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
