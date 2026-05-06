/**
 * Une apellido paterno + materno en el único campo `last_name` de `profiles`.
 * Si el materno va vacío, en paterno deben ir al menos dos partes (p. ej. "Zamora Reyes").
 */
export function combineLastNamesForStorage(paternal: string, maternal: string): { last_name: string; error?: string } {
    const pat = paternal.trim().replace(/\s+/g, ' ');
    const mat = maternal.trim().replace(/\s+/g, ' ');
    const combined = mat ? `${pat} ${mat}`.trim() : pat;
    if (!combined) {
        return { last_name: '', error: 'Escribe al menos un apellido.' };
    }
    const parts = combined.split(/\s+/).filter(Boolean);
    if (parts.length < 2) {
        return {
            last_name: combined,
            error:
                'Escribe también el apellido materno, o separa ambos apellidos en «Apellido paterno» con un espacio (ej. Zamora Reyes).',
        };
    }
    return { last_name: combined };
}
