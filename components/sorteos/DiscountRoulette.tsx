'use client';

import { useState, useRef, useEffect } from 'react';
import { X, Sparkles, Gift } from 'lucide-react';

interface RouletteSegment {
    label: string;
    value: string;
    color: string;
}

interface DiscountRouletteProps {
    isOpen: boolean;
    onClose: () => void;
    onPrize?: (prize: RouletteSegment) => void;
}

const SEGMENTS: RouletteSegment[] = [
    { label: '5% OFF', value: '5', color: '#ef4444' },
    { label: '10% OFF', value: '10', color: '#f97316' },
    { label: '¡Sigue\nparticipando!', value: '0', color: '#6b7280' },
    { label: '15% OFF', value: '15', color: '#eab308' },
    { label: '$50\nPocketCash', value: 'cash50', color: '#22c55e' },
    { label: '¡Sigue\nparticipando!', value: '0', color: '#6b7280' },
    { label: '20% OFF', value: '20', color: '#3b82f6' },
    { label: '$100\nPocketCash', value: 'cash100', color: '#a855f7' },
];

export function DiscountRoulette({ isOpen, onClose, onPrize }: DiscountRouletteProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [spinning, setSpinning] = useState(false);
    const [result, setResult] = useState<RouletteSegment | null>(null);
    const [rotation, setRotation] = useState(0);
    const animRef = useRef<number | null>(null);

    const segmentAngle = 360 / SEGMENTS.length;

    // Draw wheel
    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const size = 280;
        canvas.width = size;
        canvas.height = size;
        const cx = size / 2;
        const cy = size / 2;
        const radius = size / 2 - 4;

        ctx.clearRect(0, 0, size, size);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.translate(-cx, -cy);

        SEGMENTS.forEach((seg, i) => {
            const startAngle = (i * segmentAngle * Math.PI) / 180 - Math.PI / 2;
            const endAngle = ((i + 1) * segmentAngle * Math.PI) / 180 - Math.PI / 2;

            // Segment
            ctx.beginPath();
            ctx.moveTo(cx, cy);
            ctx.arc(cx, cy, radius, startAngle, endAngle);
            ctx.closePath();
            ctx.fillStyle = seg.color;
            ctx.fill();
            ctx.strokeStyle = '#000';
            ctx.lineWidth = 2;
            ctx.stroke();

            // Text
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(startAngle + (segmentAngle * Math.PI) / 360);
            ctx.textAlign = 'center';
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 11px sans-serif';
            ctx.shadowColor = 'rgba(0,0,0,0.5)';
            ctx.shadowBlur = 3;
            const lines = seg.label.split('\n');
            lines.forEach((line, li) => {
                ctx.fillText(line, 0, radius * 0.55 + (li * 14) - ((lines.length - 1) * 7));
            });
            ctx.restore();
        });

        // Center circle
        ctx.restore();
        ctx.beginPath();
        ctx.arc(cx, cy, 24, 0, Math.PI * 2);
        ctx.fillStyle = '#1a1a2e';
        ctx.fill();
        ctx.strokeStyle = '#fbbf24';
        ctx.lineWidth = 3;
        ctx.stroke();

        // Center text
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('🎰', cx, cy + 4);

    }, [rotation, segmentAngle]);

    const spin = () => {
        if (spinning) return;
        setSpinning(true);
        setResult(null);

        const winnerIdx = Math.floor(Math.random() * SEGMENTS.length);
        const targetAngle = 360 * 5 + (winnerIdx * segmentAngle) + segmentAngle / 2;

        let current = rotation;
        const start = performance.now();
        const duration = 5000;

        const animate = (time: number) => {
            const elapsed = time - start;
            const progress = Math.min(elapsed / duration, 1);
            // Ease out cubic
            const eased = 1 - Math.pow(1 - progress, 3);
            const newRotation = current + (targetAngle - current) * eased;
            setRotation(newRotation % 360 + (targetAngle - (targetAngle % 360)));

            if (progress < 1) {
                animRef.current = requestAnimationFrame(animate);
            } else {
                setRotation(targetAngle % 360);
                setSpinning(false);
                const prize = SEGMENTS[winnerIdx];
                setResult(prize);
                onPrize?.(prize);
            }
        };

        animRef.current = requestAnimationFrame(animate);
    };

    useEffect(() => {
        return () => {
            if (animRef.current) cancelAnimationFrame(animRef.current);
        };
    }, []);

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md">
            <div className="relative w-full max-w-sm mx-4">
                <button onClick={onClose} className="absolute -top-3 -right-3 z-10 w-8 h-8 rounded-full bg-[#333] hover:bg-[#444] flex items-center justify-center">
                    <X className="w-4 h-4 text-white" />
                </button>

                <div className="bg-gradient-to-b from-[#1a1a2e] to-[#16213e] rounded-3xl border border-white/10 p-6">
                    <h2 className="text-center text-lg font-black mb-1 flex items-center justify-center gap-2">
                        <Gift className="w-5 h-5 text-amber-400" />
                        RULETA DE DESCUENTOS
                    </h2>
                    <p className="text-center text-xs text-gray-500 mb-6">Gira y gana descuentos en PocketCash</p>

                    {/* Wheel */}
                    <div className="relative flex items-center justify-center mb-6">
                        {/* Pointer */}
                        <div className="absolute top-0 left-1/2 -translate-x-1/2 -translate-y-1 z-10">
                            <div className="w-0 h-0 border-l-[10px] border-r-[10px] border-t-[18px] border-l-transparent border-r-transparent border-t-amber-400 drop-shadow-lg" />
                        </div>
                        <canvas ref={canvasRef} className="w-[280px] h-[280px]" />
                    </div>

                    {/* Result or Spin Button */}
                    {result ? (
                        <div className="text-center">
                            {result.value === '0' ? (
                                <>
                                    <p className="text-lg font-bold text-gray-400 mb-1">¡Sigue participando!</p>
                                    <p className="text-xs text-gray-600">Mejor suerte la próxima vez</p>
                                </>
                            ) : (
                                <>
                                    <p className="text-xs text-amber-400 font-bold tracking-widest mb-1">¡GANASTE!</p>
                                    <p className="text-2xl font-black text-white">{result.label}</p>
                                    <p className="text-xs text-gray-500 mt-1">Se aplicará en tu próxima compra</p>
                                </>
                            )}
                            <button onClick={() => { setResult(null); }}
                                className="mt-4 bg-[#333] hover:bg-[#444] text-white font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors">
                                Girar de nuevo
                            </button>
                        </div>
                    ) : (
                        <button onClick={spin} disabled={spinning}
                            className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 disabled:from-gray-600 disabled:to-gray-700 text-black font-black py-4 rounded-2xl text-sm transition-all hover:scale-[1.02] shadow-lg shadow-amber-500/30">
                            {spinning ? '🎰 Girando...' : '🎰 GIRAR RULETA'}
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}
