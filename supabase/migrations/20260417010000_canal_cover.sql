-- Portada independiente del Canal de Videos
-- Separada de cover_url / cover_focal_x / cover_focal_y (perfil social y feed)

ALTER TABLE profiles
    ADD COLUMN IF NOT EXISTS canal_cover_url     TEXT,
    ADD COLUMN IF NOT EXISTS canal_cover_focal_x NUMERIC(4,3) DEFAULT 0.5,
    ADD COLUMN IF NOT EXISTS canal_cover_focal_y NUMERIC(4,3) DEFAULT 0.5;

COMMENT ON COLUMN profiles.canal_cover_url     IS 'Portada exclusiva del Canal de Videos (almacén R2). Independiente del perfil social.';
COMMENT ON COLUMN profiles.canal_cover_focal_x IS '0 = izquierda, 0.5 = centro, 1 = derecha — encuadre de la portada del canal.';
COMMENT ON COLUMN profiles.canal_cover_focal_y IS '0 = arriba, 0.5 = centro, 1 = abajo — encuadre de la portada del canal.';
