-- Solicitudes de participación en rifa gratuita: pendiente → aprobada / rechazada por el host.

create table if not exists public.live_rifa_participation_requests (
    id uuid primary key default gen_random_uuid(),
    session_id uuid not null references public.live_sessions (id) on delete cascade,
    user_id uuid not null,
    buyer_name text not null,
    status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
    ticket_number integer,
    created_at timestamptz not null default now(),
    decided_at timestamptz
);

create index if not exists live_rifa_part_req_session_status_idx
    on public.live_rifa_participation_requests (session_id, status);

create index if not exists live_rifa_part_req_session_user_idx
    on public.live_rifa_participation_requests (session_id, user_id, created_at desc);

create unique index if not exists live_rifa_part_req_one_pending_per_user
    on public.live_rifa_participation_requests (session_id, user_id)
    where status = 'pending';

alter table public.live_rifa_participation_requests enable row level security;

-- Sin políticas: solo el service role (rutas API) accede a esta tabla.

do $$
begin
    if to_regclass('public.live_rifa_participation_requests') is not null
       and not exists (
           select 1
           from pg_publication_tables
           where pubname = 'supabase_realtime'
             and schemaname = 'public'
             and tablename = 'live_rifa_participation_requests'
       ) then
        alter publication supabase_realtime add table public.live_rifa_participation_requests;
    end if;
end $$;
