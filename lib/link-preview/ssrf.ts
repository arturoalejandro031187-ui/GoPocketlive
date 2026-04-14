import dns from 'node:dns/promises';
import net from 'node:net';

const BLOCKED_HOSTNAMES = new Set(
    [
        'localhost',
        '127.0.0.1',
        '0.0.0.0',
        '::1',
        'metadata.google.internal',
        'metadata.goog',
    ].map((h) => h.toLowerCase())
);

function isPrivateIpv4(ip: string): boolean {
    const parts = ip.split('.').map((x) => parseInt(x, 10));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true; /* CGNAT */
    return false;
}

function isPrivateIp(ip: string): boolean {
    if (!ip) return true;
    if (ip === '::1') return true;
    const lower = ip.toLowerCase();
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; /* ULA */
    if (lower.includes('::ffff:')) {
        const v4 = lower.split('::ffff:')[1];
        if (v4 && net.isIPv4(v4)) return isPrivateIpv4(v4);
    }
    if (net.isIPv4(ip)) return isPrivateIpv4(ip);
    return false;
}

/**
 * Impide SSRF básico: esquema permitido, host no bloqueado y DNS que no resuelve a IP privada.
 */
export async function assertUrlSafeForServerSideFetch(raw: string): Promise<URL> {
    let u: URL;
    try {
        u = new URL(raw.trim());
    } catch {
        throw new Error('URL inválida');
    }
    if (u.username || u.password) throw new Error('URL no permitida');
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Solo http(s)');
    const host = u.hostname.toLowerCase();
    if (!host || BLOCKED_HOSTNAMES.has(host)) throw new Error('Host no permitido');
    if (host.endsWith('.localhost') || host.endsWith('.local')) throw new Error('Host no permitido');

    if (net.isIP(host)) {
        if (isPrivateIp(host)) throw new Error('IP no permitida');
        return u;
    }

    try {
        const r = await dns.lookup(host, { all: false, verbatim: true });
        if (r?.address && isPrivateIp(r.address)) throw new Error('DNS a IP privada');
    } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes('no permitida')) throw e;
        throw new Error('No se pudo resolver el host');
    }

    return u;
}
