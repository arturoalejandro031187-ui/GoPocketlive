# Revertir migración auth SSR (2026-04-11)

Copia los `.bak` de vuelta sobre los archivos originales (desde la raíz del repo):

```powershell
Copy-Item "docs\backups\auth-ssr-migration-20260411\client.ts.bak" "lib\supabase\client.ts" -Force
Copy-Item "docs\backups\auth-ssr-migration-20260411\server.ts.bak" "lib\supabase\server.ts" -Force
Copy-Item "docs\backups\auth-ssr-migration-20260411\auth-callback-page.tsx.bak" "app\auth\callback\page.tsx" -Force
Copy-Item "docs\backups\auth-ssr-migration-20260411\SessionWatcher.tsx.bak" "components\SessionWatcher.tsx" -Force
Copy-Item "docs\backups\auth-ssr-migration-20260411\proxy.ts.bak" "proxy.ts" -Force
```

Luego elimina, si existe, `lib/supabase/normalize-url.ts` (no existía antes de esta migración).

Los usuarios que ya tengan sesión solo en cookies pueden tener que volver a iniciar sesión tras volver al cliente antiguo.
