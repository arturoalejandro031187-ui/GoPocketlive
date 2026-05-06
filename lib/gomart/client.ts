export type GomartListing = {
    id: string;
    seller_id: string;
    title: string;
    description: string;
    price_mxn: number;
    is_free: boolean;
    category: string;
    condition: 'nuevo' | 'usado';
    photos: string[];
    /** Presente en listados “mine” y en API extendida. */
    status?: 'active' | 'paused' | 'sold' | 'deleted';
    seller_city: string;
    seller_state: string;
    hearts_count: number;
    shares_count: number;
    views_count: number;
    created_at: string;
};

/** Vendedor en ficha de anuncio (GET /api/gomart/listings/[id]). */
export type GomartSellerInfo = {
    id: string;
    display_name: string;
    avatar_url: string | null;
    /** ISO desde auth (alta en la plataforma). */
    member_since: string | null;
};

/** Cabecera al filtrar anuncios por vendedor (GET ?seller=). */
export type GomartSellerListBanner = {
    id: string;
    display_name: string;
    avatar_url: string | null;
};
