import fs from 'node:fs';
import path from 'node:path';

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;

  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq <= 0) continue;

    const key = trimmed.slice(0, eq).trim();
    if (!key) continue;

    const value = stripQuotes(trimmed.slice(eq + 1));
    process.env[key] = value;
  }
}

export function assertJwtLike(name, value) {
  if (!value) {
    throw new Error(`Falta ${name}`);
  }

  const segmentCount = value.split('.').length;
  if (segmentCount !== 3) {
    throw new Error(
      `${name} tiene formato inválido (espera JWT con 3 segmentos, actual: ${segmentCount})`
    );
  }
}

function decodeJwtPayload(value) {
  const parts = value.split('.');
  if (parts.length !== 3) {
    throw new Error('JWT inválido');
  }
  const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json);
}

export function assertKeyMatchesSupabaseUrl(name, keyValue, urlValue, urlName) {
  const payload = decodeJwtPayload(keyValue);
  const keyRef = payload.ref;
  if (!keyRef) {
    throw new Error(`${name} no incluye claim "ref"`);
  }

  let urlRef = '';
  try {
    const host = new URL(urlValue).hostname;
    urlRef = host.split('.')[0] || '';
  } catch {
    throw new Error(`${urlName} no es una URL válida`);
  }

  if (!urlRef) {
    throw new Error(`${urlName} no contiene project ref en el hostname`);
  }

  if (keyRef !== urlRef) {
    throw new Error(`${name} apunta a "${keyRef}" pero ${urlName} apunta a "${urlRef}"`);
  }
}
