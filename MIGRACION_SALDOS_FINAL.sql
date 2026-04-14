-- MIGRACIÓN DE SALDOS GENERADA POR THE ARCHITECT
INSERT INTO wallets (user_id, balance, currency, status)
VALUES
  ('b5736fb7-3e82-4b03-ab3e-5fa4e6203842', 203.26, 'MXN', 'active'),
  ('0c039bd8-2442-47c3-86e4-658c2da7444d', 0, 'MXN', 'active'),
  ('e8f5fdda-f686-417e-a9b3-cc84c90e4de3', 29, 'MXN', 'active'),
  ('fe1b8404-de2f-4806-a23b-0c8bcec767ce', 0, 'MXN', 'active'),
  ('a036f83d-9f84-42e6-91b0-1c08d3cfc635', 45.06, 'MXN', 'active'),
  ('51cca655-d241-40a9-8ac8-f7bf8414c90c', 9, 'MXN', 'active'),
  ('e3ef4809-89dc-4fe8-83dc-15f26baea7fa', 0, 'MXN', 'active'),
  ('9a8ae70d-5500-4976-a315-688850781ab0', 0, 'MXN', 'active'),
  ('90ed0a5a-40bf-4540-9133-d7fe3447715e', 4589.97, 'MXN', 'active'),
  ('50dc2793-5546-4c21-9704-2ba479df4a38', 935, 'MXN', 'active'),
  ('86f3aca0-5d8d-41e6-923c-bd5e014c9abd', 9138.21, 'MXN', 'active'),
  ('303ecb30-01df-4ee9-b7f9-0db9591e9396', 5064.8, 'MXN', 'active'),
  ('84fcaca5-3e25-465a-baeb-c771bc497df8', 781.47, 'MXN', 'active')
ON CONFLICT (user_id) DO UPDATE SET 
  balance = EXCLUDED.balance,
  status = EXCLUDED.status,
  updated_at = now();