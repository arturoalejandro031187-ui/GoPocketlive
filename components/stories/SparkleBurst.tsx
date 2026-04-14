'use client';

import React, { useEffect, useState } from 'react';

interface Particle {
    id: number;
    x: number;
    y: number;
    size: number;
    color: string;
    vx: number;
    vy: number;
}

interface SparkleBurstProps {
    x: number;
    y: number;
    colorKey?: 'blue' | 'pink' | 'purple' | 'viewed';
    onComplete: () => void;
}

const PARTICLE_COLORS: Record<string, string> = {
    blue: '#3b82f6',
    pink: '#ec4899',
    purple: '#a855f7',
    viewed: '#ffffff',
};

/**
 * Efecto de destellos (partículas) compacto y eficiente.
 * Se activa en el punto (x, y) relativo al viewport o contenedor.
 */
export function SparkleBurst({ x, y, colorKey = 'blue', onComplete }: SparkleBurstProps) {
    const [particles, setParticles] = useState<Particle[]>([]);
    
    useEffect(() => {
        // Soporte para prefers-reduced-motion
        const isReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (isReduced) {
            onComplete();
            return;
        }

        const count = 10;
        const newParticles: Particle[] = [];
        const baseColor = PARTICLE_COLORS[colorKey];

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const speed = 1 + Math.random() * 3;
            // 70% Blanco / 30% Color (según feedback del usuario)
            const isWhite = Math.random() > 0.3;
            
            newParticles.push({
                id: i,
                x: 0,
                y: 0,
                size: 2 + Math.random() * 3,
                color: isWhite ? '#ffffff' : baseColor,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
            });
        }
        setParticles(newParticles);

        const timeout = setTimeout(onComplete, 800);
        return () => clearTimeout(timeout);
    }, [x, y, colorKey, onComplete]);

    return (
        <div 
            className="pointer-events-none fixed z-[9999]" 
            style={{ left: x, top: y }}
        >
            {particles.map(p => (
                <div
                    key={p.id}
                    className="absolute rounded-full animate-sparkle-fly"
                    style={{
                        backgroundColor: p.color,
                        width: p.size,
                        height: p.size,
                        boxShadow: `0 0 ${p.size * 2}px ${p.color}`,
                        '--tw-vx': `${p.vx * 40}px`,
                        '--tw-vy': `${p.vy * 40}px`,
                    } as any}
                />
            ))}
            <style jsx>{`
                @keyframes sparkle-fly {
                    0% {
                        transform: translate(0, 0) scale(1);
                        opacity: 1;
                    }
                    100% {
                        transform: translate(var(--tw-vx), var(--tw-vy)) scale(0);
                        opacity: 0;
                    }
                }
                .animate-sparkle-fly {
                    animation: sparkle-fly 0.7s cubic-bezier(0.1, 0.8, 0.3, 1) forwards;
                }
            `}</style>
        </div>
    );
}
