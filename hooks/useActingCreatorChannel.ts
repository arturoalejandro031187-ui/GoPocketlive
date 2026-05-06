'use client';

import { useCallback, useEffect, useState } from 'react';
import {
    readActingCreatorChannel,
    type ActingCreatorChannel,
} from '@/lib/social/creatorChannelActingStorage';

/**
 * Canal con el que se comenta en el muro (persistente hasta cambiar perfil en el switcher).
 */
export function useActingCreatorChannel(): ActingCreatorChannel | null {
    const [ch, setCh] = useState<ActingCreatorChannel | null>(() =>
        typeof window !== 'undefined' ? readActingCreatorChannel() : null,
    );

    const refresh = useCallback(() => {
        setCh(readActingCreatorChannel());
    }, []);

    useEffect(() => {
        refresh();
        const onCh = () => refresh();
        const onProf = () => refresh();
        window.addEventListener('gp-channel-acting-change', onCh);
        window.addEventListener('gp-profile-switch', onProf);
        return () => {
            window.removeEventListener('gp-channel-acting-change', onCh);
            window.removeEventListener('gp-profile-switch', onProf);
        };
    }, [refresh]);

    return ch;
}
