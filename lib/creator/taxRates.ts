export type CreatorTaxRates = {
    iva_no_rfc: number;
    isr_no_rfc: number;
    iva_with_rfc: number;
    isr_with_rfc: number;
};

export const DEFAULT_CREATOR_TAX_RATES: CreatorTaxRates = {
    iva_no_rfc: 16,
    isr_no_rfc: 20,
    iva_with_rfc: 8,
    isr_with_rfc: 2,
};

export function parseTaxRatesFromJsonb(v: unknown): CreatorTaxRates {
    if (!v || typeof v !== 'object') return { ...DEFAULT_CREATOR_TAX_RATES };
    const o = v as Record<string, unknown>;
    const n = (x: unknown, d: number) => {
        const t = Number(x);
        return Number.isFinite(t) && t >= 0 && t <= 100 ? t : d;
    };
    return {
        iva_no_rfc: n(o.iva_no_rfc, DEFAULT_CREATOR_TAX_RATES.iva_no_rfc),
        isr_no_rfc: n(o.isr_no_rfc, DEFAULT_CREATOR_TAX_RATES.isr_no_rfc),
        iva_with_rfc: n(o.iva_with_rfc, DEFAULT_CREATOR_TAX_RATES.iva_with_rfc),
        isr_with_rfc: n(o.isr_with_rfc, DEFAULT_CREATOR_TAX_RATES.isr_with_rfc),
    };
}

/** RFC mexicano típico persona moral/física: 12–13 caracteres alfanuméricos */
export function hasValidRfcShape(rfc: string | null | undefined): boolean {
    const s = String(rfc || '')
        .trim()
        .toUpperCase();
    if (s.length < 12 || s.length > 13) return false;
    return /^[A-ZÑ&]{3,4}[0-9]{6}[A-Z0-9]{3}$/.test(s);
}

/**
 * Porcentajes a retener sobre un monto bruto (informativo; el cobro real depende del flujo de pago).
 */
export function creatorTaxPercentTotals(rfc: string | null | undefined, rates: CreatorTaxRates): { iva: number; isr: number; label: string } {
    if (hasValidRfcShape(rfc)) {
        return { iva: rates.iva_with_rfc, isr: rates.isr_with_rfc, label: 'Con RFC registrado' };
    }
    return { iva: rates.iva_no_rfc, isr: rates.isr_no_rfc, label: 'Sin RFC válido' };
}
