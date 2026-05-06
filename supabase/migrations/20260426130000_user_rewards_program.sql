-- Programa de recompensas (puntos + retos + referidos). BD Live (public.*).

CREATE TABLE IF NOT EXISTS public.user_rewards_enrollment (
  user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  participating boolean NOT NULL DEFAULT false,
  participating_at timestamptz,
  referral_code text NOT NULL,
  referred_by_user_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  referral_milestone_index int NOT NULL DEFAULT 0,
  referral_segment_count int NOT NULL DEFAULT 0,
  total_points int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_rewards_enrollment_referral_milestone_index_check
    CHECK (referral_milestone_index >= 0 AND referral_milestone_index <= 4),
  CONSTRAINT user_rewards_enrollment_referral_segment_count_check
    CHECK (referral_segment_count >= 0),
  CONSTRAINT user_rewards_enrollment_total_points_check
    CHECK (total_points >= 0)
);

CREATE UNIQUE INDEX IF NOT EXISTS user_rewards_enrollment_referral_code_lower_idx
  ON public.user_rewards_enrollment (lower(referral_code));

CREATE INDEX IF NOT EXISTS user_rewards_enrollment_participating_idx
  ON public.user_rewards_enrollment (participating) WHERE participating = true;

COMMENT ON TABLE public.user_rewards_enrollment IS
  'Participación en programa de recompensas, código de referido y contador segmentado de referidos.';

CREATE TABLE IF NOT EXISTS public.user_rewards_challenges (
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  challenge_id int NOT NULL CHECK (challenge_id >= 1 AND challenge_id <= 10),
  progress int NOT NULL DEFAULT 0,
  goal int NOT NULL,
  completed_at timestamptz,
  points_awarded int NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, challenge_id)
);

CREATE INDEX IF NOT EXISTS user_rewards_challenges_completed_idx
  ON public.user_rewards_challenges (user_id) WHERE completed_at IS NOT NULL;

COMMENT ON TABLE public.user_rewards_challenges IS
  'Progreso y completado de cada reto (1–10).';

CREATE TABLE IF NOT EXISTS public.user_rewards_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  delta int NOT NULL,
  reason text NOT NULL,
  challenge_id int,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS user_rewards_ledger_user_created_idx
  ON public.user_rewards_ledger (user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_rewards_referrals (
  referred_user_id uuid PRIMARY KEY REFERENCES public.profiles (id) ON DELETE CASCADE,
  referrer_user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  qualified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_rewards_referrals_no_self CHECK (referred_user_id <> referrer_user_id)
);

CREATE INDEX IF NOT EXISTS user_rewards_referrals_referrer_idx
  ON public.user_rewards_referrals (referrer_user_id);

COMMENT ON TABLE public.user_rewards_referrals IS
  'Atribución referido→referidor. qualified_at cuando el referido completa perfil.';

ALTER TABLE public.user_rewards_enrollment ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_rewards_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_rewards_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_rewards_referrals ENABLE ROW LEVEL SECURITY;
