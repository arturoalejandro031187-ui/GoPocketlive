#!/usr/bin/env node
/**
 * Prueba servidor→servidor el bridge PocketCash (misma firma que lib/bridge/security.ts).
 *
 * Uso:
 *   node scripts/test-bridge-connectivity.mjs
 *   node scripts/test-bridge-connectivity.mjs <user_uuid>
 *
 * Lee POCKETCASH_API_URL y BRIDGE_SECRET desde el entorno o desde .env.local (raíz del repo).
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

function signPayload(secret, payload) {
  const data = typeof payload === 'string' ? payload : JSON.stringify(payload);
  return crypto.createHmac('sha256', secret).update(data).digest('hex');
}

async function main() {
  loadEnvLocal();

  const base = (process.env.POCKETCASH_API_URL || '').trim().replace(/\/$/, '');
  const secret = (process.env.BRIDGE_SECRET || '').trim();
  const userId = (process.argv[2] || process.env.TEST_BRIDGE_USER_ID || '').trim();

  if (!base) {
    console.error('❌ Falta POCKETCASH_API_URL (entorno o .env.local)');
    process.exit(1);
  }
  if (!secret) {
    console.error('❌ Falta BRIDGE_SECRET (entorno o .env.local)');
    process.exit(1);
  }
  if (!userId) {
    console.error('❌ Pasa un UUID de usuario: node scripts/test-bridge-connectivity.mjs <user_uuid>');
    console.error('   (o define TEST_BRIDGE_USER_ID en .env.local)');
    process.exit(1);
  }

  const balancePayload = { user_id: userId };
  const sigBalance = signPayload(secret, balancePayload);
  const balanceUrl = `${base}/api/bridge/wallet/balance?user_id=${encodeURIComponent(userId)}`;

  console.log('→ GET', balanceUrl);
  const resBalance = await fetch(balanceUrl, {
    headers: {
      'x-bridge-signature': sigBalance,
      'x-bridge-client': 'gopocket-live-standalone',
      'Content-Type': 'application/json',
    },
  });
  const bodyBalance = await resBalance.json().catch(() => ({}));
  console.log('  Status:', resBalance.status, bodyBalance);

  const limit = 5;
  const txPayload = { user_id: userId, limit };
  const sigTx = signPayload(secret, txPayload);
  const txUrl = `${base}/api/bridge/wallet/transactions?user_id=${encodeURIComponent(userId)}&limit=${limit}`;
  console.log('→ GET', txUrl);
  const resTx = await fetch(txUrl, {
    headers: {
      'x-bridge-signature': sigTx,
      'x-bridge-client': 'gopocket-live-standalone',
      'Content-Type': 'application/json',
    },
  });
  const bodyTx = await resTx.json().catch(() => ({}));
  console.log('  Status:', resTx.status, bodyTx);

  if (resBalance.ok && bodyBalance.ok === true) {
    console.log('\n✅ Bridge saldo: OK');
  } else {
    console.log('\n❌ Bridge saldo: falló');
    if (resBalance.status === 401) {
      console.log('   → 401: BRIDGE_SECRET distinto entre este script y Vercel (PocketCash), o espacios/comillas mal copiados.');
    } else if (resBalance.status === 400 && String(bodyBalance.error || '').includes('no existe en Auth')) {
      console.log('   → 400: Ese user_id no está en Auth del proyecto PocketCash (solo existe en principal). Hay que crear/sync el usuario en Supabase Auth de PocketCash.');
    } else if (resBalance.status === 404) {
      console.log('   → 404: Revisa POCKETCASH_API_URL (dominio y sin path de más).');
    } else if (resBalance.status >= 500) {
      console.log('   → 5xx: Error en servidor PocketCash / DB. Mira logs de Vercel (pocketcash).');
    } else {
      console.log('   → Revisa BRIDGE_SECRET, POCKETCASH_API_URL y respuesta JSON de arriba.');
    }
  }
  if (resTx.ok && bodyTx.ok === true) {
    console.log('✅ Bridge movimientos: OK');
  } else {
    console.log('⚠️ Bridge movimientos: revisar');
    if (resTx.status === 401) console.log('   → 401: misma causa que saldo (firma / BRIDGE_SECRET).');
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
