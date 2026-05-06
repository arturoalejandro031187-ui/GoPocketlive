-- Permisos por sección del panel admin (empleados con acceso parcial).
-- Los superadmin siguen en live_administrators / PLATFORM_OWNER_USER_IDS; los jefes pueden usar profiles.is_admin para gestionar equipo.

create table if not exists public.live_staff_menu_permissions (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references public.profiles (id) on delete cascade,
    menu_key text not null,
    created_at timestamptz not null default now(),
    constraint live_staff_menu_permissions_user_menu unique (user_id, menu_key)
);

create index if not exists live_staff_menu_permissions_user_id_idx
    on public.live_staff_menu_permissions (user_id);

comment on table public.live_staff_menu_permissions is
    'Claves de menú admin permitidas por usuario (empleados). Ver ADMIN_PLATFORM_NAV.menuKey en el repo.';

alter table public.live_staff_menu_permissions enable row level security;

-- Solo service_role / backend con service key escribe; el cliente usa API Next.
drop policy if exists "live_staff_menu_permissions_service_all" on public.live_staff_menu_permissions;
create policy "live_staff_menu_permissions_service_all"
    on public.live_staff_menu_permissions
    for all
    using (auth.role() = 'service_role')
    with check (auth.role() = 'service_role');

-- Lectura propia para diagnóstico opcional (JWT usuario); la app usa API con service role.
drop policy if exists "live_staff_menu_permissions_select_own" on public.live_staff_menu_permissions;
create policy "live_staff_menu_permissions_select_own"
    on public.live_staff_menu_permissions
    for select
    using (auth.uid() = user_id);
