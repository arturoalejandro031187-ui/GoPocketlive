'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { Smartphone, X, Plus, Trash2, Loader2 } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

// ═══════════════════════════════════════════════════════════════════════════════
// QR Camera Manager — Add phone cameras via QR code
// Supports multiple simultaneous camera connections (up to 2 QR cameras).
// Each QR code gets its own unique identity (cam2-*) so multiple phones can
// coexist in the same LiveKit room without disconnecting each other.
// ═══════════════════════════════════════════════════════════════════════════════

interface GeneratedCode {
    code: string;
    qrUrl: string;
    identity: string;
    label: string;
}

interface QRCameraManagerProps {
    sessionId?: string;
    onCameraCountChange?: (count: number) => void;
    compact?: boolean;
}

const MAX_QR_CAMERAS = 2;

export function QRCameraManager({ sessionId, onCameraCountChange, compact = false }: QRCameraManagerProps) {
    // All generated camera codes (each phone gets its own QR)
    const [generatedCodes, setGeneratedCodes] = useState<GeneratedCode[]>([]);
    const [generating, setGenerating] = useState(false);
    const [genError, setGenError] = useState<string | null>(null);
    const [copied, setCopied] = useState<string | null>(null);

    const autoGenTriedRef = useRef(false);

    /** Solicita un código al servidor. Devuelve true solo si se añadió un QR a la lista. */
    const generateNewCode = useCallback(async (): Promise<boolean> => {
        if (!sessionId) {
            setGenError('Primero inicia tu live para agregar cámaras');
            return false;
        }
        if (generatedCodes.length >= MAX_QR_CAMERAS) {
            setGenError(`Máximo ${MAX_QR_CAMERAS} cámaras QR permitidas`);
            return false;
        }

        setGenerating(true);
        setGenError(null);

        try {
            const { supabase } = await import('@/lib/supabase/client');
            const { data: { session: authSession } } = await supabase.auth.getSession();
            const authToken = authSession?.access_token;

            const headers: Record<string, string> = { 'Content-Type': 'application/json' };
            if (authToken) headers['Authorization'] = `Bearer ${authToken}`;

            const res = await fetch('/api/camera-token', {
                method: 'POST',
                headers,
                body: JSON.stringify({ session_id: sessionId }),
            });
            const data = await res.json();

            if (res.ok && (data.qr_url || data.code)) {
                const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
                const qrUrl = data.qr_url || `${baseUrl}/live/camera2?c=${data.code}`;
                const newCode: GeneratedCode = {
                    code: data.code,
                    qrUrl,
                    identity: data.identity || `cam2-unknown-${Date.now()}`,
                    label: '', // se asigna con índice real al hacer setState
                };
                setGeneratedCodes((prev) => {
                    if (prev.some((c) => c.code === data.code)) return prev;
                    const camNumber = prev.length + 2;
                    const withLabel: GeneratedCode = { ...newCode, label: `Cámara ${camNumber}` };
                    const next = [...prev, withLabel];
                    onCameraCountChange?.(next.length);
                    return next;
                });
                return true;
            }
            const parts = [data.error, data.detail, data.fallback_detail, data.hint].filter(Boolean);
            setGenError(parts.length ? parts.join('\n\n') : 'Error al generar código');
            return false;
        } catch {
            setGenError('Error de red. Intenta de nuevo.');
            return false;
        } finally {
            setGenerating(false);
        }
    }, [sessionId, generatedCodes.length, onCameraCountChange]);

    useEffect(() => {
        autoGenTriedRef.current = false;
    }, [sessionId, compact]);

    // Modo compact: un intento automático de generar el primer QR (si falla, el host usa «Agregar cámara»)
    useEffect(() => {
        if (!compact || !sessionId || generatedCodes.length > 0) return;
        if (autoGenTriedRef.current) return;
        autoGenTriedRef.current = true;
        void generateNewCode().then((ok) => {
            if (!ok) autoGenTriedRef.current = false;
        });
    }, [sessionId, compact, generatedCodes.length, generateNewCode]);

    const removeCode = (index: number) => {
        setGeneratedCodes((prev) => {
            const next = prev.filter((_, i) => i !== index);
            onCameraCountChange?.(next.length);
            return next;
        });
    };

    const copyLink = async (url: string, code: string) => {
        try {
            await navigator.clipboard.writeText(url);
            setCopied(code);
            setTimeout(() => setCopied(null), 2000);
        } catch { }
    };

    const canAddMore = generatedCodes.length < MAX_QR_CAMERAS;

    return (
        <div className="bg-white/5 backdrop-blur-sm border border-white/10 rounded-xl p-3 space-y-3">
            <div className="flex items-center justify-between">
                <h4 className="text-white text-xs font-bold flex items-center gap-2">
                    <Smartphone className="w-3.5 h-3.5 text-blue-400" />
                    Cámaras Adicionales
                    {generatedCodes.length > 0 && (
                        <span className="bg-blue-600/30 text-blue-400 text-[10px] font-bold px-1.5 py-0.5 rounded-full">
                            {generatedCodes.length}/{MAX_QR_CAMERAS}
                        </span>
                    )}
                </h4>
            </div>

            {/* Error message */}
            {genError && (
                <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-lg px-3 py-2">
                    <p className="text-red-400 text-xs flex-1">{genError}</p>
                    <button onClick={() => setGenError(null)} className="text-red-400 hover:text-red-300">
                        <X className="w-3 h-3" />
                    </button>
                </div>
            )}

            {/* Generated QR Codes */}
            {generatedCodes.map((cam, i) => (
                <div key={cam.code} className="bg-white/5 rounded-xl p-3 space-y-2 border border-white/10">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse" />
                            <span className="text-white text-[11px] font-bold">{cam.label}</span>
                        </div>
                        <button
                            onClick={() => removeCode(i)}
                            className="text-gray-600 hover:text-red-400 transition-colors"
                            title="Quitar"
                        >
                            <Trash2 className="w-3 h-3" />
                        </button>
                    </div>

                    {/* QR Code */}
                    <div className="flex justify-center">
                        <div className="bg-white p-2 rounded-xl shadow-xl">
                            <QRCodeSVG
                                value={cam.qrUrl}
                                size={compact ? 120 : 150}
                                level="M"
                                includeMargin={false}
                                bgColor="#ffffff"
                                fgColor="#000000"
                            />
                        </div>
                    </div>

                    {/* URL + Copy */}
                    <div className="flex gap-1.5">
                        <div className="flex-1 bg-gray-800 rounded-lg px-2 py-1.5 overflow-hidden">
                            <code className="text-[9px] text-blue-400 font-mono truncate block">{cam.qrUrl}</code>
                        </div>
                        <button
                            onClick={() => copyLink(cam.qrUrl, cam.code)}
                            className={`flex-shrink-0 px-2.5 rounded-lg text-[10px] font-bold transition-all ${
                                copied === cam.code ? 'bg-green-600 text-white' : 'bg-white/10 text-gray-400 hover:text-white'
                            }`}
                        >
                            {copied === cam.code ? '✓' : 'Copiar'}
                        </button>
                    </div>
                </div>
            ))}

            {/* Add Camera Button */}
            {canAddMore && (
                <button
                    onClick={generateNewCode}
                    disabled={generating}
                    className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-xs font-bold transition-all bg-white/5 border border-dashed border-white/20 text-gray-400 hover:text-white hover:border-white/40 disabled:opacity-50"
                >
                    {generating ? (
                        <><Loader2 className="w-3.5 h-3.5 animate-spin" /> Generando código...</>
                    ) : (
                        <><Plus className="w-3.5 h-3.5" /> {generatedCodes.length === 0 ? 'Agregar cámara de celular' : 'Agregar otra cámara'}</>
                    )}
                </button>
            )}

            {/* Instructions */}
            {generatedCodes.length > 0 && (
                <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-2.5">
                    <ol className="text-[10px] text-blue-300 space-y-1 list-decimal list-inside">
                        <li>Abre la cámara de tu celular</li>
                        <li>Escanea el código QR</li>
                        <li>Permite acceso a la cámara</li>
                        <li>¡Listo! Tu celular es ahora una cámara extra</li>
                    </ol>
                    <p className="text-[10px] text-blue-400/60 mt-2 font-medium">
                        💡 Cada cámara tiene su propio QR. Escanea cada código con un celular diferente.
                    </p>
                </div>
            )}
        </div>
    );
}
