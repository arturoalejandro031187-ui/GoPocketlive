import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');

function loadEnvLocal() {
  const p = path.join(root, '.env.local');
  if (!fs.existsSync(p)) return;
  const text = fs.readFileSync(p, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1);
    }
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
}

// -----------------------------------------------------------------------------
// FRANCOTIRADOR GOPOCKET LIVE -> GOPOCKET MARKETPLACE (Producción / local)
// Firma el body crudo igual que Live. Para 200 + upsert real necesitas:
//   MIRROR_TEST_HOST_ID = UUID de un usuario que exista en auth.users del Supabase PRINCIPAL.
// Opcional: MIRROR_TEST_SESSION_ID (UUID); si no, se genera uno nuevo por disparo.
// -----------------------------------------------------------------------------

loadEnvLocal();

const TARGET_API_URL = (process.env.GOPOCKET_API_URL || 'http://localhost:3000').replace(/\/$/, '');
const BRIDGE_SECRET = (process.env.BRIDGE_SECRET || '').trim();
if (!BRIDGE_SECRET) {
  console.error('❌ Define BRIDGE_SECRET (mismo valor que Vercel / .env.local).');
  process.exit(1);
}

const TEST_HOST = (process.env.MIRROR_TEST_HOST_ID || '').trim();
const TEST_SESSION = (process.env.MIRROR_TEST_SESSION_ID || '').trim() || crypto.randomUUID();

function signPayload(dataString) {
  return crypto.createHmac('sha256', BRIDGE_SECRET).update(dataString).digest('hex');
}

/** Misma forma que lib/bridge/mirror.ts (sin cover_url si no aplica). */
function buildSessionPayload() {
  return {
    id: TEST_SESSION,
    host_id: TEST_HOST || '00000000-0000-0000-0000-000000000001',
    title: 'Venta Nocturna de Prueba (francotirador)',
    status: 'live',
    event_type: 'venta_live',
    mirror_token: 'gopocket-live-standalone-v1',
  };
}

async function fireTestShot() {
  const sessionPayload = buildSessionPayload();

  if (!TEST_HOST) {
    console.warn(
      '\n⚠️  MIRROR_TEST_HOST_ID no definido. Se usa un UUID placeholder: el upsert fallará si hay FK a auth.users (esperado).'
    );
    console.warn('    Para 200 real: exporta MIRROR_TEST_HOST_ID=<uuid de un usuario real del marketplace>\n');
  }

  console.log(`\n🛸 [Live-Shooter] ${TARGET_API_URL}/api/bridge/mirror/session`);
  const rawBodyString = JSON.stringify(sessionPayload);
  const signature = signPayload(rawBodyString);
  console.log(`🔐 Firma HMAC (primeros chars): ${signature.substring(0, 16)}...`);

  try {
    const res = await fetch(`${TARGET_API_URL}/api/bridge/mirror/session`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-bridge-client': 'gopocket-live-standalone',
        'x-bridge-signature': signature,
      },
      body: rawBodyString,
    });

    const responseText = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(responseText);
    } catch {
      parsed = responseText;
    }

    const statusText =
      res.status === 200
        ? '✅ 200 OK (firma + DB)'
        : res.status === 401
          ? '❌ 401 (firma rechazada)'
          : res.status === 403
            ? '❌ 403 (firma inválida)'
            : `⚠️ ${res.status}`;

    console.log(`\n🎯 Resultado: ${statusText}`);
    console.log(`📄 Respuesta:`, parsed);

    if (res.status === 500 && parsed && parsed.error === 'DB error' && !TEST_HOST) {
      console.log(
        '\n💡 Con tabla + FK: define MIRROR_TEST_HOST_ID con un UUID que exista en auth.users (principal) y vuelve a ejecutar.'
      );
    }
  } catch (err) {
    console.error(`💥 Error de conexión hacia ${TARGET_API_URL}:`, err.message);
  }
}

fireTestShot();
