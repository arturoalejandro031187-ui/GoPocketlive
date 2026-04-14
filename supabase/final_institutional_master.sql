-- ═══════════════════════════════════════════════════════════════════════════════
-- SQL: CONFIGURACIÓN MAESTRA INSTITUCIONAL Y ACCESO PARA ADMINS
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. ASIGNAR CUENTA INSTITUCIONAL COMO MAESTRA
-- Perfil: admin@gopocket.com.mx
-- ID: 0c039bd8-2442-47c3-86e4-658c2da7444d
update app_settings 
set master_account_id = '0c039bd8-2442-47c3-86e4-658c2da7444d',
    live_commission_rate = 0.10
where id = 1;

-- 2. ASEGURAR WALLET DE LA PLATAFORMA
insert into wallets (user_id, balance, pocket_cash, currency)
values ('0c039bd8-2442-47c3-86e4-658c2da7444d', 0, 0, 'MXN')
on conflict (user_id) do nothing;

-- 3. PERMISOS (OPCIONAL)
-- Asegúrate de que los usuarios que necesiten ver esto estén en la tabla 'admin_users'.
-- Actualmente identificados: Alejandro y admin@gopocket.com.mx
-- Para añadir un nuevo admin:
-- insert into admin_users (user_id, role) values ('NUEVO_ID', 'admin') on conflict do nothing;
