import { useEffect, useState } from 'react';

const DEFAULT_ACCENT = '#E91E63';
const API = process.env.EXPO_PUBLIC_API_URL ?? 'https://live.gopocket.com.mx';

function isHexColor(v: string): boolean {
  return /^#?[0-9a-f]{6}$/i.test(String(v || '').trim());
}

function normalizeHex(v: string | null | undefined): string {
  const s = String(v || '').trim();
  if (!isHexColor(s)) return DEFAULT_ACCENT;
  return s.startsWith('#') ? s : `#${s}`;
}

function hexToRgb(hex: string): [number, number, number] {
  const n = normalizeHex(hex).replace('#', '');
  return [parseInt(n.slice(0, 2), 16), parseInt(n.slice(2, 4), 16), parseInt(n.slice(4, 6), 16)];
}

export function toRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, alpha));
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function useAdminAccent() {
  const [accent, setAccent] = useState<string>(DEFAULT_ACCENT);

  useEffect(() => {
    let alive = true;
    const run = async () => {
      try {
        const base = API.replace(/\/$/, '');
        const res = await fetch(`${base}/api/theme/admin`, { cache: 'no-store' });
        const j = await res.json().catch(() => ({}));
        if (!alive) return;
        setAccent(normalizeHex(typeof j?.hex === 'string' ? j.hex : null));
      } catch {
        if (alive) setAccent(DEFAULT_ACCENT);
      }
    };
    void run();
    return () => {
      alive = false;
    };
  }, []);

  return {
    accent,
    accentSoft: toRgba(accent, 0.12),
    accentSoftBorder: toRgba(accent, 0.28),
  };
}
