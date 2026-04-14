'use client';

import { useEffect, useState } from 'react';

/**
 * En móvil/tablet táctil conviene ofrecer explícitamente galería vs cámara
 * (dos `<input>`: uno sin `capture`, otro con `capture="environment"`).
 */
export function useOfferMediaSourceSheet(): boolean {
    const [ready, setReady] = useState(false);
    const [offer, setOffer] = useState(false);

    useEffect(() => {
        setReady(true);
    }, []);

    useEffect(() => {
        if (!ready || typeof window === 'undefined') return;
        const coarse = window.matchMedia('(pointer: coarse)');
        const narrow = window.matchMedia('(max-width: 768px)');
        const sync = () => setOffer(coarse.matches || narrow.matches);
        sync();
        coarse.addEventListener('change', sync);
        narrow.addEventListener('change', sync);
        return () => {
            coarse.removeEventListener('change', sync);
            narrow.removeEventListener('change', sync);
        };
    }, [ready]);

    return offer;
}
