/** JSON almacenado en `social_posts.link_preview` / `dm_messages.link_preview`. */
export type LinkPreviewRecord = {
    url: string;
    canonical_url?: string | null;
    title: string | null;
    description: string | null;
    image: string | null;
    site_name: string | null;
    fetched_at: string;
};
