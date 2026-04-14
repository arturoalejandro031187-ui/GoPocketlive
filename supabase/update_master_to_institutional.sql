-- ═══════════════════════════════════════════════════════════════════════════════
-- SQL: CONFIGURACIÓN DE CUENTA MAESTRA INSTITUCIONAL (GOPOCKET)
-- ═══════════════════════════════════════════════════════════════════════════════

-- 1. IDENTIFICACIÓN Y CONFIGURACIÓN DE LA CUENTA MAESTRA
-- Usaremos el perfil 'admin@gopocket.com.mx' (ID: 0c039bd8-2442-47c3-86e4-658c2da7444d)
update app_settings 
set master_account_id = '0c039bd8-2442-47c3-86e4-658c2da7444d',
    live_commission_rate = 0.10
where id = 1;

-- 2. ASEGURAR QUE TENGA WALLET
insert into wallets (user_id, balance, pocket_cash, currency)
values ('0c039bd8-2442-47c3-86e4-658c2da7444d', 0, 0, 'MXN')
on conflict (user_id) do nothing;

-- 3. ACTUALIZACIÓN DE RPC DE REGALOS (Asegurar que use el nuevo ID dinámicamente)
-- (La función ya está configurada para leer de app_settings en el SQL anterior)
-- Si por algún motivo se hardcodeó el ID de Alejandro, este update en app_settings lo corrige.
