/**
 * Ejemplo: finalizar un live en GoPocket Live usando el bridge (sin JWT de usuario).
 *
 * Uso:
 *   LIVE_API_URL=https://live.gopocket.com.mx SESSION_ID=<uuid> node scripts/end-live-via-bridge.mjs
 *
 * Requiere BRIDGE_SECRET (mismo valor en Vercel del proyecto Live y del que llama).
 */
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

loadEnvLocal();

const LIVE_API_URL = (process.env.LIVE_API_URL || 'https://live.gopocket.com.mx').replace(/\/$/, '');
const BRIDGE_SECRET = (process.env.BRIDGE_SECRET || '').trim();
const BRIDGE_CLIENT_ID = (process.env.BRIDGE_CLIENT_ID || 'gopocket-app').trim();
const SESSION_ID = (process.env.SESSION_ID || process.argv[2] || '').trim();

if (!BRIDGE_SECRET) {
  console.error('❌ Define BRIDGE_SECRET');
  process.exit(1);
}
if (!SESSION_ID) {
  console.error('❌ Pasa SESSION_ID o: SESSION_ID=<uuid> node scripts/end-live-via-bridge.mjs');
  process.exit(1);
}

const rawBody = JSON.stringify({ session_id: SESSION_ID });
const signature = crypto.createHmac('sha256', BRIDGE_SECRET).update(rawBody, 'utf8').digest('hex');

const url = `${LIVE_API_URL}/api/bridge/live/end-session`;
console.log('POST', url);

const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-bridge-signature': signature,
    'x-bridge-client': BRIDGE_CLIENT_ID,
  },
  body: rawBody,
});

const text = await res.text();
console.log(res.status, text);
