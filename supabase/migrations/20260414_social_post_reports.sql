-- Tabla para denuncias de publicaciones
create table if not exists social_post_reports (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references social_posts(id) on delete cascade,
  reporter_user_id text not null,
  reason text not null default 'Contenido inapropiado',
  status text not null default 'pending', -- pending | reviewed | dismissed
  admin_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);

-- Indices
create index if not exists social_post_reports_post_id_idx on social_post_reports(post_id);
create index if not exists social_post_reports_status_idx on social_post_reports(status);
create index if not exists social_post_reports_reporter_idx on social_post_reports(reporter_user_id);
