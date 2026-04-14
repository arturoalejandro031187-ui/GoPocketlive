/** Paquetes Tienda GoCoins: 1 MXN = 10 GoCoins (validación servidor). */
export const GOCOINS_PACKAGES = [
    { id: 'p10', coins: 100, priceMXN: 10 },
    { id: 'p50', coins: 500, priceMXN: 50 },
    { id: 'p100', coins: 1000, priceMXN: 100 },
    { id: 'p250', coins: 2500, priceMXN: 250 },
    { id: 'p500', coins: 5000, priceMXN: 500 },
    { id: 'p1000', coins: 10000, priceMXN: 1000 },
    { id: 'p1500', coins: 15000, priceMXN: 1500 },
    { id: 'p2500', coins: 25000, priceMXN: 2500 },
    { id: 'p5000', coins: 50000, priceMXN: 5000 },
    { id: 'p7500', coins: 75000, priceMXN: 7500 },
    { id: 'p10000', coins: 100000, priceMXN: 10000 },
] as const;

export type GocoinPackageId = (typeof GOCOINS_PACKAGES)[number]['id'];

export function findGocoinPackageById(id: string) {
    return GOCOINS_PACKAGES.find((p) => p.id === id) ?? null;
}

/** Montos sugeridos para donar en post (GoCoins enteros). */
export const GOCOINS_POST_GIFT_PRESETS = [100, 500, 1000, 2500, 5000, 10000] as const;

export const GOCOINS_GIFT_MIN = 1;
export const GOCOINS_GIFT_MAX = 1_000_000;
