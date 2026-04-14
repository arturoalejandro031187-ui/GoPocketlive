-- ═══════════════════════════════════════════════════════════════════════════
-- GoPocket Live — Comunidades (grupos estilo Facebook)
-- Roles: admin, moderator, member | Estado: pending, approved, muted, banned
-- ═══════════════════════════════════════════════════════════════════════════

-- ── 1. Comunidad ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.communities (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name            TEXT NOT NULL CHECK (char_length(trim(name)) >= 2),
  description     TEXT,
  cover_url       TEXT,
  cover_focal_x   DOUBLE PRECISION DEFAULT 0.5,
  cover_focal_y   DOUBLE PRECISION DEFAULT 0.5,
  privacy         TEXT NOT NULL DEFAULT 'public'
    CHECK (privacy IN ('public', 'private')),
  creator_id      UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.communities IS 'Grupos / comunidades GoPocket';
COMMENT ON COLUMN public.communities.privacy IS 'public: visible y posts en muro global; private: solo miembros aprobados';

CREATE INDEX IF NOT EXISTS communities_privacy_created_idx
  ON public.communities (privacy, created_at DESC);
CREATE INDEX IF NOT EXISTS communities_creator_idx ON public.communities (creator_id);

-- ── 2. Miembros ────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.community_members (
  community_id UUID NOT NULL REFERENCES public.communities (id) ON DELETE CASCADE,
  user_id      UUID NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  role         TEXT NOT NULL DEFAULT 'member'
    CHECK (role IN ('admin', 'moderator', 'member')),
  status       TEXT NOT NULL DEFAULT 'approved'
    CHECK (status IN ('pending', 'approved', 'muted', 'banned')),
  joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (community_id, user_id)
);

CREATE INDEX IF NOT EXISTS community_members_user_idx ON public.community_members (user_id);
CREATE INDEX IF NOT EXISTS community_members_community_status_idx
  ON public.community_members (community_id, status);

-- ── 3. Reglas del grupo ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.community_rules (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  community_id  UUID NOT NULL REFERENCES public.communities (id) ON DELETE CASCADE,
  title         TEXT NOT NULL,
  description   TEXT,
  sort_order    INT NOT NULL DEFAULT 0,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS community_rules_community_sort_idx
  ON public.community_rules (community_id, sort_order);

-- ── 4. Posts vinculados a comunidad ────────────────────────────────────────
ALTER TABLE public.social_posts
  ADD COLUMN IF NOT EXISTS community_id UUID REFERENCES public.communities (id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS social_posts_community_id_idx ON public.social_posts (community_id)
  WHERE community_id IS NOT NULL;

COMMENT ON COLUMN public.social_posts.community_id IS
  'NULL = muro normal / perfil; con valor = publicación dentro de la comunidad';

-- ── 5. Creador entra como admin aprobado ───────────────────────────────────
CREATE OR REPLACE FUNCTION public.communities_creator_as_admin_member()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.community_members (community_id, user_id, role, status, joined_at)
  VALUES (NEW.id, NEW.creator_id, 'admin', 'approved', now())
  ON CONFLICT (community_id, user_id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_communities_creator_member ON public.communities;
CREATE TRIGGER tr_communities_creator_member
  AFTER INSERT ON public.communities
  FOR EACH ROW
  EXECUTE PROCEDURE public.communities_creator_as_admin_member();

-- updated_at communities
CREATE OR REPLACE FUNCTION public.touch_communities_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tr_communities_updated_at ON public.communities;
CREATE TRIGGER tr_communities_updated_at
  BEFORE UPDATE ON public.communities
  FOR EACH ROW
  EXECUTE PROCEDURE public.touch_communities_updated_at();

-- ═══════════════════════════════════════════════════════════════════════════
-- RLS (cliente anónimo / JWT; service_role sigue sin restricciones)
-- ═══════════════════════════════════════════════════════════════════════════

ALTER TABLE public.communities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_rules ENABLE ROW LEVEL SECURITY;

-- Comunidades: públicas visibles para todos; privadas solo si miembro aprobado (no baneado)
CREATE POLICY communities_select_visible
  ON public.communities FOR SELECT
  USING (
    privacy = 'public'
    OR EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = communities.id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
    )
  );

CREATE POLICY communities_insert_creator
  ON public.communities FOR INSERT
  WITH CHECK (auth.uid() = creator_id);

CREATE POLICY communities_update_admin
  ON public.communities FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = communities.id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role = 'admin'
    )
  );

-- Miembros: uno mismo; admins/mods ven filas de su comunidad
CREATE POLICY community_members_select_self
  ON public.community_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY community_members_select_staff
  ON public.community_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = community_members.community_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role IN ('admin', 'moderator')
    )
  );

-- Solo solicitudes pendientes desde el cliente; aprobaciones y altas con service_role / API
CREATE POLICY community_members_insert_pending_self
  ON public.community_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'member'
    AND status = 'pending'
  );

CREATE POLICY community_members_update_staff
  ON public.community_members FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = community_members.community_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role IN ('admin', 'moderator')
    )
  );

-- Reglas: visibles si la comunidad es visible para el usuario (misma lógica que communities)
CREATE POLICY community_rules_select
  ON public.community_rules FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM public.communities c
      WHERE c.id = community_rules.community_id
        AND (
          c.privacy = 'public'
          OR EXISTS (
            SELECT 1 FROM public.community_members cm
            WHERE cm.community_id = c.id
              AND cm.user_id = auth.uid()
              AND cm.status = 'approved'
          )
        )
    )
  );

CREATE POLICY community_rules_insert_admin
  ON public.community_rules FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = community_rules.community_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role = 'admin'
    )
  );

CREATE POLICY community_rules_update_admin
  ON public.community_rules FOR UPDATE
  USING (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = community_rules.community_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role = 'admin'
    )
  );

CREATE POLICY community_rules_delete_admin
  ON public.community_rules FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.community_members cm
      WHERE cm.community_id = community_rules.community_id
        AND cm.user_id = auth.uid()
        AND cm.status = 'approved'
        AND cm.role = 'admin'
    )
  );
