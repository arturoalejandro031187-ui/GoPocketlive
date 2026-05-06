-- GoMart MVP (publicaciones estilo marketplace para web + app).

CREATE TABLE IF NOT EXISTS public.gomart_listings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 4 AND 120),
  description text NOT NULL CHECK (char_length(trim(description)) BETWEEN 10 AND 4000),
  price_mxn numeric(12,2) NOT NULL DEFAULT 0 CHECK (price_mxn >= 0),
  is_free boolean NOT NULL DEFAULT false,
  category text NOT NULL,
  condition text NOT NULL CHECK (condition IN ('nuevo', 'usado')),
  photos text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'sold', 'deleted')),
  seller_city text NOT NULL,
  seller_state text NOT NULL,
  hearts_count int NOT NULL DEFAULT 0 CHECK (hearts_count >= 0),
  shares_count int NOT NULL DEFAULT 0 CHECK (shares_count >= 0),
  views_count int NOT NULL DEFAULT 0 CHECK (views_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gomart_listings_active_created_idx
  ON public.gomart_listings (status, created_at DESC);
CREATE INDEX IF NOT EXISTS gomart_listings_category_idx
  ON public.gomart_listings (category);
CREATE INDEX IF NOT EXISTS gomart_listings_city_state_idx
  ON public.gomart_listings (seller_state, seller_city);
CREATE INDEX IF NOT EXISTS gomart_listings_seller_idx
  ON public.gomart_listings (seller_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.gomart_listing_reactions (
  listing_id uuid NOT NULL REFERENCES public.gomart_listings (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, user_id)
);

CREATE TABLE IF NOT EXISTS public.gomart_listing_views (
  listing_id uuid NOT NULL REFERENCES public.gomart_listings (id) ON DELETE CASCADE,
  viewer_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  viewed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (listing_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS public.gomart_listing_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  listing_id uuid NOT NULL REFERENCES public.gomart_listings (id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  body text NOT NULL CHECK (char_length(trim(body)) BETWEEN 2 AND 500),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS gomart_questions_listing_created_idx
  ON public.gomart_listing_questions (listing_id, created_at ASC);

ALTER TABLE public.gomart_listings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gomart_listing_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gomart_listing_views ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.gomart_listing_questions ENABLE ROW LEVEL SECURITY;
