'use client';

import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export function GiftReactionAnimation({ imageUrl }: { imageUrl: string }) {
    const [isVisible, setIsVisible] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => setIsVisible(false), 5000);
        return () => clearTimeout(timer);
    }, []);

    if (!isVisible) return null;

    // Polvo estelar (estrellas que caen lentamente)
    const stardust = Array.from({ length: 25 }).map((_, i) => ({
        id: i,
        x: Math.random() * 200 - 100,
        y: 100 + Math.random() * 300,
        size: 2 + Math.random() * 4,
        delay: 0.5 + Math.random() * 2,
        duration: 2 + Math.random() * 2,
    }));

    return (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center z-[200] overflow-visible">
            <AnimatePresence>
                {/* 1. EL BIG BANG (Destello inicial) */}
                <motion.div
                    initial={{ scale: 0, opacity: 0 }}
                    animate={{ scale: [0, 4], opacity: [0, 1, 0] }}
                    transition={{ duration: 0.4, ease: "easeOut" }}
                    className="absolute w-64 h-64 bg-white rounded-full blur-3xl z-[210]"
                />

                {/* 2. ANILLOS DE ENERGÍA */}
                {[0, 1].map((i) => (
                    <motion.div
                        key={`ring-${i}`}
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 3, opacity: [0, 0.4, 0] }}
                        transition={{ duration: 0.8, delay: i * 0.2, ease: "easeOut" }}
                        className="absolute w-40 h-40 border-2 border-pink-400 rounded-full z-[205]"
                    />
                ))}

                {/* 3. POLVO ESTELAR (Caída mágica) */}
                {stardust.map((s) => (
                    <motion.div
                        key={`star-${s.id}`}
                        initial={{ x: s.x, y: -20, scale: 0, opacity: 0 }}
                        animate={{ 
                            y: s.y, 
                            opacity: [0, 0.8, 0],
                            scale: [0, 1, 0.5],
                            rotate: 360
                        }}
                        transition={{ 
                            duration: s.duration, 
                            delay: s.delay, 
                            ease: "linear" 
                        }}
                        className="absolute w-1 h-1 bg-yellow-200 rounded-full shadow-[0_0_8px_white] z-[202]"
                        style={{ width: s.size, height: s.size }}
                    />
                ))}

                {/* 4. EL REGALO "EXPLOSIVO" (Solo entrada) */}
                <motion.div
                    initial={{ scale: 0.2, opacity: 0, rotate: -45 }}
                    animate={{ 
                        scale: [0.2, 1.8, 1], 
                        opacity: [0, 1, 1],
                        rotate: [-45, 10, 0] 
                    }}
                    transition={{ 
                        duration: 0.8, 
                        ease: [0.34, 1.56, 0.64, 1], // Custom bounce
                        times: [0, 0.6, 1]
                    }}
                    className="absolute z-[215]"
                >
                    <div className="relative">
                         {/* Aura de luz detrás del regalo */}
                        <motion.div 
                            animate={{ opacity: [0.4, 0.8, 0.4], scale: [1, 1.2, 1] }}
                            transition={{ duration: 2, repeat: Infinity }}
                            className="absolute inset-0 bg-yellow-400/30 blur-3xl rounded-full"
                        />
                        <img 
                            src={imageUrl} 
                            alt="" 
                            className="w-56 h-56 object-contain filter drop-shadow-[0_0_40px_rgba(255,255,255,0.9)]"
                        />
                    </div>
                </motion.div>
            </AnimatePresence>
        </div>
    );
}
