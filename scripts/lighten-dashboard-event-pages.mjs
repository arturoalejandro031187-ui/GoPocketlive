/**
 * Simuladores de evento (dashboard) → cromado claro; la franja de "pantalla" puede seguir oscura.
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const files = [
    'app/(app-shell)/dashboard/venta-live/page.tsx',
    'app/(app-shell)/dashboard/masterclass/page.tsx',
    'app/(app-shell)/dashboard/podcast/page.tsx',
    'app/(app-shell)/dashboard/despacho/page.tsx',
    'app/(app-shell)/dashboard/streamer/page.tsx',
    'app/(app-shell)/dashboard/beneficencia/page.tsx',
    'app/(app-shell)/dashboard/rifa/page.tsx',
    'app/(app-shell)/dashboard/conciertos/page.tsx',
];

const pairs = [
    ['bg-gray-950', 'bg-[#F0F2F5]'],
    ['w-80 bg-gray-900 border-l border-gray-800', 'w-80 shrink-0 bg-white border-l border-gray-200 shadow-sm'],
    ['flex border-b border-gray-800 overflow-x-auto', 'flex border-b border-gray-200 bg-gray-50 overflow-x-auto'],
    ['flex border-b border-gray-800', 'flex border-b border-gray-200 bg-gray-50'],
    ['bg-gray-800 rounded-xl p-3 border border-gray-700 space-y-2', 'bg-gray-50 rounded-xl p-3 border border-gray-200 space-y-2'],
    ['bg-gray-800 rounded-xl p-3 border flex', 'bg-gray-50 rounded-xl p-3 border border-gray-200 flex'],
    ['bg-gray-800 rounded-xl p-3 border border-gray-700', 'bg-gray-50 rounded-xl p-3 border border-gray-200'],
    ['bg-gray-800 rounded-lg p-2.5 border border-gray-700', 'bg-gray-50 rounded-lg p-2.5 border border-gray-200'],
    ['bg-gray-800 rounded-lg p-2', 'bg-gray-50 rounded-lg p-2 border border-gray-100'],
    ['bg-gray-800 hover:bg-gray-700 border border-gray-700', 'bg-gray-100 hover:bg-gray-200 border border-gray-200'],
    ['bg-gray-700 hover:bg-gray-600 text-white', 'bg-gray-200 hover:bg-gray-300 text-gray-800'],
    ['bg-gray-700 text-white', 'bg-white text-gray-900'],
    ['bg-gray-700 text-gray-400', 'bg-gray-100 text-gray-600'],
    ['bg-gray-800 text-white text-xs', 'bg-white text-gray-900 text-xs'],
    ['bg-gray-800 text-white', 'bg-gray-50 text-gray-900'],
    ['bg-gray-800 rounded-full px-3 py-1.5 gap-2', 'bg-gray-100 rounded-full px-3 py-1.5 gap-2 border border-gray-200'],
    ['bg-gray-800 flex items-center justify-center', 'bg-gray-100 flex items-center justify-center border border-gray-200'],
    ['hover:bg-gray-700', 'hover:bg-gray-200'],
    ['text-white font-bold text-sm', 'text-gray-900 font-bold text-sm'],
    ['text-white/50 hover:text-white', 'text-gray-400 hover:text-gray-700'],
    ['bg-black/70 backdrop-blur-md rounded-xl', 'bg-white/95 backdrop-blur-md rounded-xl border border-gray-200 shadow-lg'],
    ['bg-black/40 text-white/70', 'bg-white/90 text-gray-600 border border-gray-200/80'],
    ['bg-black/50 text-white', 'bg-white/95 text-gray-800 border border-gray-200'],
    ['rounded-full bg-gray-800 text-white flex', 'rounded-full bg-gray-200 text-gray-800 border border-gray-300 flex'],
    ['text-xs font-semibold text-white truncate', 'text-xs font-semibold text-gray-900 truncate'],
    ["'bg-gray-800 text-white'", "'bg-gray-200 text-gray-800'"],
];

for (const rel of files) {
    const fp = path.join(root, rel);
    if (!fs.existsSync(fp)) {
        console.warn('skip missing', rel);
        continue;
    }
    let s = fs.readFileSync(fp, 'utf8');
    const orig = s;
    for (const [a, b] of pairs) {
        s = s.split(a).join(b);
    }
    if (s !== orig) {
        fs.writeFileSync(fp, s, 'utf8');
        console.log('updated', rel);
    } else {
        console.log('unchanged', rel);
    }
}
