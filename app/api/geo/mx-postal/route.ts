import { NextRequest, NextResponse } from 'next/server';

const NOMINATIM_UA = 'GoPocket-Live/1.0 (https://live.gopocket.com.mx)';

function osmAddressMunicipioNames(addr: Record<string, unknown> | undefined): string[] {
    if (!addr) return [];
    const keys = ['municipality', 'city', 'town', 'city_district', 'county'] as const;
    const out: string[] = [];
    for (const k of keys) {
        const v = String(addr[k] ?? '').trim();
        if (!v || /^\d{5}$/.test(v)) continue;
        if (!out.some((x) => x.toLowerCase() === v.toLowerCase())) out.push(v);
    }
    return out;
}

/** Municipios / ciudades asociados al CP en OSM (no son colonias). */
async function nominatimMunicipiosByPostal(cp: string): Promise<string[]> {
    try {
        const url = new URL('https://nominatim.openstreetmap.org/search');
        url.searchParams.set('postalcode', cp);
        url.searchParams.set('countrycodes', 'mx');
        url.searchParams.set('format', 'jsonv2');
        url.searchParams.set('limit', '10');
        url.searchParams.set('addressdetails', '1');
        url.searchParams.set('accept-language', 'es');

        const res = await fetch(url.toString(), {
            headers: { 'User-Agent': NOMINATIM_UA },
            next: { revalidate: 604800 },
        });
        if (!res.ok) return [];
        const arr = (await res.json()) as Array<{ address?: Record<string, unknown> }>;
        if (!Array.isArray(arr)) return [];
        const names: string[] = [];
        for (const item of arr) {
            for (const n of osmAddressMunicipioNames(item.address)) {
                if (!names.some((x) => x.toLowerCase() === n.toLowerCase())) names.push(n);
            }
        }
        return names;
    } catch {
        return [];
    }
}

/** GET /api/geo/mx-postal?cp=06470 — Zippopotam (colonias) + Nominatim/OSM (municipio por CP). */
export async function GET(req: NextRequest) {
    try {
        const raw = req.nextUrl.searchParams.get('cp')?.replace(/\D/g, '') ?? '';
        if (raw.length !== 5) {
            return NextResponse.json({ error: 'Indica un código postal de 5 dígitos (México).' }, { status: 400 });
        }

        const upstream = await fetch(`https://api.zippopotam.us/mx/${raw}`, {
            next: { revalidate: 86400 },
        });
        if (!upstream.ok) {
            return NextResponse.json({ error: 'No se encontró información para ese código postal.' }, { status: 404 });
        }

        const j = (await upstream.json()) as {
            country?: string;
            places?: Array<Record<string, string>>;
            ['post code']?: string;
        };

        const settlementsLower = new Set<string>();
        const placesBase = (j.places || []).map((p) => {
            const settlement = String(p['place name'] ?? '').trim();
            if (settlement) settlementsLower.add(settlement.toLowerCase());
            return {
                settlement,
                state: String(p.state ?? '').trim(),
                state_abbr: String(p['state abbreviation'] ?? '').trim(),
                lat: String(p.latitude ?? '').trim(),
                lon: String(p.longitude ?? '').trim(),
            };
        });

        const nominatimList = await nominatimMunicipiosByPostal(raw);
        const municipio_suggestions = nominatimList.filter(
            (m) => m && !settlementsLower.has(m.toLowerCase()),
        );
        const defaultMuni = municipio_suggestions[0] || '';

        const places = placesBase.map((row) => ({
            ...row,
            suggested_municipality: defaultMuni,
        }));

        return NextResponse.json({
            ok: true,
            postal_code: j['post code'] ?? raw,
            country: j.country ?? 'Mexico',
            places,
            municipio_suggestions,
        });
    } catch (e: unknown) {
        return NextResponse.json({ error: e instanceof Error ? e.message : 'Error' }, { status: 500 });
    }
}
