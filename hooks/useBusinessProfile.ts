'use client';

import { useContext } from 'react';
import { BusinessProfileContext } from '@/components/business/BusinessProfileContext';

/**
 * Identidad activa (personal vs negocio). Único punto de entrada: evita imports rotos
 * desde el archivo del Provider y nombres inconsistentes.
 */
export function useBusinessProfile() {
    return useContext(BusinessProfileContext);
}

/** @deprecated Usar `useBusinessProfile`; se mantiene por compatibilidad con el código existente. */
export const useActiveProfile = useBusinessProfile;
