-- ═══════════════════════════════════════════════════════════════════════════════
-- GoPocket Live: Interactive Game Tables (Standalone Parity)
-- ═══════════════════════════════════════════════════════════════════════════════

-- ─────────────────────────────────────────────────────────────────────────────
-- LOTERÍA
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists live_loteria_status (
  session_id uuid primary key references live_sessions(id) on delete cascade,
  current_card_id int,
  history int[] default '{}'::int[],
  is_running boolean default false,
  game_mode text default 'full', -- 'full', 'lines', 'single'
  registration_open boolean default false,
  max_players int default 10,
  updated_at timestamptz default now()
);

create table if not exists live_loteria_players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references live_sessions(id) on delete cascade,
  user_id uuid not null,
  name text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  carton_seed int,
  marks int[] default '{}'::int[],
  created_at timestamptz default now(),
  unique(session_id, user_id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- BINGO
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists live_bingo_status (
  session_id uuid primary key references live_sessions(id) on delete cascade,
  current_number int,
  history int[] default '{}'::int[],
  is_running boolean default false,
  registration_open boolean default false,
  max_players int default 24,
  updated_at timestamptz default now()
);

create table if not exists live_bingo_players (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references live_sessions(id) on delete cascade,
  user_id uuid not null,
  name text,
  status text not null default 'pending' check (status in ('pending', 'approved')),
  carton_seed int,
  marks int[] default '{}'::int[],
  created_at timestamptz default now(),
  unique(session_id, user_id)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- RIFAS (Advanced Ticketing)
-- ─────────────────────────────────────────────────────────────────────────────
-- Nota: Ya existe la tabla base but extendemos para inventario si necesario
-- Nombre alineado con lib/rifaTickets.service.ts y APIs (live_rifa_tickets, no "rifas")
create table if not exists live_rifa_tickets (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references live_sessions(id) on delete cascade,
  user_id uuid not null,
  ticket_number int not null,
  buyer_name text,
  buyer_avatar text,
  tx_id uuid,
  created_at timestamptz default now(),
  unique(session_id, ticket_number)
);

-- ─────────────────────────────────────────────────────────────────────────────
-- SETLIST / VOTING
-- ─────────────────────────────────────────────────────────────────────────────
create table if not exists live_setlist_voting (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references live_sessions(id) on delete cascade,
  song_title text not null,
  votes int default 0,
  created_at timestamptz default now()
);

-- ─────────────────────────────────────────────────────────────────────────────
-- RLS & REALTIME
-- ─────────────────────────────────────────────────────────────────────────────
alter table live_loteria_status enable row level security;
alter table live_loteria_players enable row level security;
alter table live_bingo_status enable row level security;
alter table live_bingo_players enable row level security;
alter table live_rifa_tickets enable row level security;
alter table live_setlist_voting enable row level security;

-- Lectura pública para espectadores/participantes
create policy "Public Read Loteria Status" on live_loteria_status for select using (true);
create policy "Public Read Loteria Players" on live_loteria_players for select using (true);
create policy "Public Read Bingo Status" on live_bingo_status for select using (true);
create policy "Public Read Bingo Players" on live_bingo_players for select using (true);
create policy "Public Read Rifa Tickets" on live_rifa_tickets for select using (true);
create policy "Public Read Setlist" on live_setlist_voting for select using (true);

-- Escritura controlada por el Host (via API / RPC) o RLS si se usa direct browser (no recomendado para lógica de juego)
-- Para paridad, daremos acceso SELECT a todos y el Host gestiona vía service_role en el backend.

-- Enable Realtime
alter publication supabase_realtime add table live_loteria_status;
alter publication supabase_realtime add table live_loteria_players;
alter publication supabase_realtime add table live_bingo_status;
alter publication supabase_realtime add table live_bingo_players;
alter publication supabase_realtime add table live_rifa_tickets;
alter publication supabase_realtime add table live_setlist_voting;
