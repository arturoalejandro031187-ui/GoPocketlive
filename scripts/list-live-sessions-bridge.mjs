/**
 * Ejemplo: listar overview de lives vía bridge (sin JWT).
 *
 *   LIVE_API_URL=https://live.gopocket.com.mx node scripts/list-live-sessions-bridge.mjs
 *
 * Si en Vercel definiste BRIDGE_INBOUND_ALLOWED_CLIENTS, exporta el mismo id:
 *   BRIDGE_CLIENT_ID=gopocket-app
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
const CLIENT = (process.env.BRIDGE_CLIENT_ID || 'gopocket-app').trim();

if (!BRIDGE_SECRET) {
  console.error('❌ Define BRIDGE_SECRET');
  process.exit(1);
}

const rawBody = JSON.stringify({ limit: 300 });
const signature = crypto.createHmac('sha256', BRIDGE_SECRET).update(rawBody, 'utf8').digest('hex');

const url = `${LIVE_API_URL}/api/bridge/live/sessions-overview`;
const res = await fetch(url, {
  method: 'POST',
  headers: {
    'Content-Type': 'application/json',
    'x-bridge-signature': signature,
    'x-bridge-client': CLIENT,
  },
  body: rawBody,
});

const text = await res.text();
console.log(res.status, text.slice(0, 2000));
