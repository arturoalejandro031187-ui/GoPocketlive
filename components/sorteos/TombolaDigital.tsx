'use client';

import { useState, useEffect, useRef } from 'react';
import { Trophy, Sparkles, X } from 'lucide-react';

interface TombolaProps {
    participants: { id: string; name: string; avatar?: string }[];
    isOpen: boolean;
    onClose: () => void;
    onWinnerSelected?: (winner: { id: string; name: string }) => void;
}

export function TombolaDigital({ participants, isOpen, onClose, onWinnerSelected }: TombolaProps) {
    const [phase, setPhase] = useState<'idle' | 'spinning' | 'revealing' | 'winner'>('idle');
    const [currentIdx, setCurrentIdx] = useState(0);
    const [winner, setWinner] = useState<{ id: string; name: string } | null>(null);
    const intervalRef = useRef<NodeJS.Timeout | null>(null);

    const startSpin = () => {
        if (participants.length === 0) return;
        setPhase('spinning');
        setWinner(null);

        let speed = 50;
        let elapsed = 0;
        const totalDuration = 4000;
        let idx = 0;

        const spin = () => {
            idx = (idx + 1) % participants.length;
            setCurrentIdx(idx);
            elapsed += speed;

            if (elapsed >= totalDuration) {
                // Pick winner
                const winnerIdx = Math.floor(Math.random() * participants.length);
                setCurrentIdx(winnerIdx);
                setPhase('revealing');

                setTimeout(() => {
                    setWinner(participants[winnerIdx]);
                    setPhase('winner');
                    onWinnerSelected?.(participants[winnerIdx]);
                }, 1500);
                return;
            }

            // Gradually slow down
            if (elapsed > totalDuration * 0.5) speed = 100;
            if (elapsed > totalDuration * 0.7) speed = 200;
            if (elapsed > totalDuration * 0.85) speed = 400;
            if (elapsed > totalDuration * 0.95) speed = 600;

            intervalRef.current = setTimeout(spin, speed);
        };

        intervalRef.current = setTimeout(spin, speed);
    };

    useEffect(() => {
        return () => {
            if (intervalRef.current) clearTimeout(intervalRef.current);
        };
    }, []);

    useEffect(() => {
        if (!isOpen) {
            setPhase('idle');
            setWinner(null);
            if (intervalRef.current) clearTimeout(intervalRef.current);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const current = participants[currentIdx];

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 backdrop-blur-md">
            <div className="relative w-full max-w-md mx-4">
                {/* Close */}
                <button onClick={onClose} className="absolute -top-3 -right-3 z-10 w-8 h-8 rounded-full bg-[#333] hover:bg-[#444] flex items-center justify-center">
                    <X className="w-4 h-4 text-white" />
                </button>

                <div className="bg-gradient-to-b from-[#1a1a2e] to-[#16213e] rounded-3xl border border-white/10 overflow-hidden">
                    {/* Header */}
                    <div className="bg-gradient-to-r from-amber-500/20 to-yellow-500/20 px-6 py-4 text-center border-b border-white/10">
                        <h2 className="text-lg font-black flex items-center justify-center gap-2">
                            <Sparkles className="w-5 h-5 text-amber-400" />
                            TÓMBOLA DIGITAL
                            <Sparkles className="w-5 h-5 text-amber-400" />
                        </h2>
                        <p className="text-xs text-amber-300/70 mt-1">{participants.length} participantes</p>
                    </div>

                    {/* Drum Area */}
                    <div className="px-6 py-8">
                        {phase === 'idle' && (
                            <div className="text-center">
                                <div className="w-32 h-32 mx-auto rounded-full bg-gradient-to-br from-amber-500/30 to-yellow-600/30 border-4 border-amber-500/50 flex items-center justify-center mb-6 shadow-[0_0_60px_rgba(245,158,11,0.3)]">
                                    <Trophy className="w-14 h-14 text-amber-400" />
                                </div>
                                <button onClick={startSpin}
                                    className="bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-600 hover:to-yellow-600 text-black font-black px-8 py-4 rounded-2xl text-sm transition-all hover:scale-105 shadow-lg shadow-amber-500/30">
                                    🎰 GIRAR TÓMBOLA
                                </button>
                            </div>
                        )}

                        {(phase === 'spinning' || phase === 'revealing') && current && (
                            <div className="text-center">
                                {/* Spinning drum visual */}
                                <div className={`w-32 h-32 mx-auto rounded-full border-4 flex items-center justify-center mb-6 transition-all duration-200 ${phase === 'revealing'
                                        ? 'border-amber-400 bg-amber-500/20 shadow-[0_0_80px_rgba(245,158,11,0.5)] scale-110'
                                        : 'border-white/30 bg-white/5 animate-pulse'
                                    }`}>
                                    {current.avatar ? (
                                        <img src={current.avatar} alt="" className="w-24 h-24 rounded-full object-cover" />
                                    ) : (
                                        <span className="text-4xl font-black text-white">
                                            {current.name[0]?.toUpperCase()}
                                        </span>
                                    )}
                                </div>
                                <p className={`text-lg font-bold transition-all ${phase === 'revealing' ? 'text-amber-300 text-2xl' : 'text-gray-300'}`}>
                                    {current.name}
                                </p>
                                {phase === 'spinning' && (
                                    <p className="text-xs text-gray-500 mt-2 animate-pulse">Seleccionando ganador...</p>
                                )}
                            </div>
                        )}

                        {phase === 'winner' && winner && (
                            <div className="text-center animate-in">
                                <div className="relative">
                                    <div className="w-36 h-36 mx-auto rounded-full border-4 border-amber-400 bg-gradient-to-br from-amber-500/30 to-yellow-600/30 flex items-center justify-center mb-4 shadow-[0_0_100px_rgba(245,158,11,0.5)]">
                                        {winner.name ? (
                                            <span className="text-5xl font-black text-amber-300">
                                                {winner.name[0]?.toUpperCase()}
                                            </span>
                                        ) : null}
                                    </div>
                                    <div className="absolute -top-2 left-1/2 -translate-x-1/2 text-4xl">🎉</div>
                                </div>
                                <p className="text-xs text-amber-400 font-bold tracking-widest mb-1">¡GANADOR!</p>
                                <p className="text-3xl font-black text-white mb-2">{winner.name}</p>
                                <p className="text-xs text-gray-500">🏆 ¡Felicidades!</p>

                                <button onClick={() => { setPhase('idle'); setWinner(null); }}
                                    className="mt-6 bg-[#333] hover:bg-[#444] text-white font-semibold px-6 py-2.5 rounded-xl text-sm transition-colors">
                                    Girar de nuevo
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Participants Grid */}
                    {phase !== 'winner' && (
                        <div className="px-6 pb-6">
                            <p className="text-[10px] text-gray-600 font-bold mb-2">PARTICIPANTES</p>
                            <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                                {participants.map((p, i) => (
                                    <span key={p.id} className={`text-[10px] px-2 py-1 rounded-md font-medium transition-all ${phase === 'spinning' && i === currentIdx
                                            ? 'bg-amber-500/30 text-amber-300 scale-110'
                                            : 'bg-[#222] text-gray-400'
                                        }`}>
                                        {p.name}
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
