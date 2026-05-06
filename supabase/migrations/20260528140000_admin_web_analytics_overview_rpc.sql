-- Agregación de analítica web en BD (sin límite de ~1000 filas por request ni cargar millones de filas al Node).
CREATE OR REPLACE FUNCTION public.admin_web_analytics_overview (p_since timestamptz)
    RETURNS jsonb
    LANGUAGE sql
    STABLE
    SECURITY DEFINER
    SET search_path = public
    AS $$
WITH page_norm AS (
    SELECT
        CASE WHEN nullif(trim(coalesce(page_path, '')), '') IS NULL THEN
            '(sin-path)'
        ELSE
            trim(coalesce(page_path, ''))
        END AS path_key,
        coalesce(nullif(trim(coalesce(source, '')), ''), 'direct') AS src_key,
        nullif(trim(coalesce(social_network, '')), '') AS soc_key,
        is_guest,
        coalesce(nullif(trim(coalesce(visitor_hash, '')), ''), nullif(trim(coalesce(session_id, '')), '')) AS vis_key,
        nullif(trim(coalesce(session_id, '')), '') AS sess_key
    FROM
        public.web_page_events
    WHERE
        created_at >= p_since
),
post_norm AS (
    SELECT
        nullif(trim(coalesce(post_id::text, '')), '') AS pid,
        coalesce(nullif(trim(coalesce(visitor_hash, '')), ''), nullif(trim(coalesce(session_id, '')), '')) AS vis_key
    FROM
        public.web_post_views
    WHERE
        created_at >= p_since
)
    SELECT
        jsonb_build_object('totals', jsonb_build_object('page_views', (
                    SELECT
                        count(*)::bigint
                    FROM page_norm), 'post_views', (
                    SELECT
                        count(*)::bigint
                    FROM post_norm), 'unique_visitors', (
                    SELECT
                        count(DISTINCT vis_key)
                    FROM page_norm
                WHERE
                    vis_key IS NOT NULL), 'unique_guest_visitors', (
                    SELECT
                        count(DISTINCT vis_key)
                    FROM page_norm
                WHERE
                    is_guest
                    AND vis_key IS NOT NULL), 'unique_sessions', (
                    SELECT
                        count(DISTINCT sess_key)
                    FROM page_norm
                WHERE
                    sess_key IS NOT NULL), 'unique_post_visitors', (
                    SELECT
                        count(DISTINCT vis_key)
                    FROM post_norm
                WHERE
                    vis_key IS NOT NULL), 'guest_page_views', (
                    SELECT
                        count(*)::bigint
                    FROM page_norm
                WHERE
                    is_guest)), 'top_pages', (
                SELECT
                    coalesce(jsonb_agg(jsonb_build_object('key', path_key, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
                FROM (
                    SELECT
                        path_key,
                        count(*)::int AS cnt
                    FROM
                        page_norm
                    GROUP BY
                        path_key
                    ORDER BY
                        cnt DESC
                    LIMIT 20) tp), 'top_guest_pages', (
                SELECT
                    coalesce(jsonb_agg(jsonb_build_object('key', path_key, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
                FROM (
                    SELECT
                        path_key,
                        count(*)::int AS cnt
                    FROM
                        page_norm
                    WHERE
                        is_guest
                    GROUP BY
                        path_key
                    ORDER BY
                        cnt DESC
                    LIMIT 20) tg), 'top_posts', (
                SELECT
                    coalesce(jsonb_agg(jsonb_build_object('key', pid, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
                FROM (
                    SELECT
                        pid,
                        count(*)::int AS cnt
                    FROM
                        post_norm
                    WHERE
                        pid IS NOT NULL
                    GROUP BY
                        pid
                    ORDER BY
                        cnt DESC
                    LIMIT 20) tpo), 'traffic_sources', (
                SELECT
                    coalesce(jsonb_agg(jsonb_build_object('key', src_key, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
                FROM (
                    SELECT
                        src_key,
                        count(*)::int AS cnt
                    FROM
                        page_norm
                    GROUP BY
                        src_key
                    ORDER BY
                        cnt DESC
                    LIMIT 10) ts), 'social_sources', (
                SELECT
                    coalesce(jsonb_agg(jsonb_build_object('key', soc_key, 'count', cnt) ORDER BY cnt DESC), '[]'::jsonb)
                FROM (
                    SELECT
                        soc_key,
                        count(*)::int AS cnt
                    FROM
                        page_norm
                    WHERE
                        soc_key IS NOT NULL
                    GROUP BY
                        soc_key
                    ORDER BY
                        cnt DESC
                    LIMIT 10) ss));
$$;

COMMENT ON FUNCTION public.admin_web_analytics_overview (timestamptz) IS 'Resumen admin de web_page_events / web_post_views desde p_since. Solo service_role; evita tope de filas en REST.';

REVOKE ALL ON FUNCTION public.admin_web_analytics_overview (timestamptz)
    FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.admin_web_analytics_overview (timestamptz) TO service_role;
