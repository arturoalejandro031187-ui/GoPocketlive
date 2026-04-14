-- Posts solo-muro: no aparecen en Feed Social del dashboard (explorar / seguidos).
alter table public.social_posts
  add column if not exists profile_wall_only boolean not null default false;

comment on column public.social_posts.profile_wall_only is
  'true = solo visible en el muro /perfil del autor; excluido del feed del dashboard';

create index if not exists social_posts_feed_visible_idx
  on public.social_posts (created_at desc)
  where profile_wall_only = false;
