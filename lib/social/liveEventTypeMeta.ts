import type { LucideIcon } from 'lucide-react';
import {
    Tv,
    GraduationCap,
    Briefcase,
    Mic,
    Music,
    Ticket,
    Heart,
    Gamepad2,
    BookOpen,
} from 'lucide-react';

/** Metadatos para chips de tipo de evento en tarjetas de live (feed / perfil). */
export function liveEventTypeMeta(eventType: string | null | undefined): {
    label: string;
    color: string;
    Icon: LucideIcon;
} {
    const id = (eventType || 'venta_live').toLowerCase();
    const map: Record<string, { label: string; color: string; Icon: LucideIcon }> = {
        venta_live: { label: 'Ventas', color: '#f44336', Icon: Tv },
        masterclass: { label: 'Masterclass', color: '#9c27b0', Icon: GraduationCap },
        servicio: { label: 'Servicios', color: '#2196f3', Icon: Briefcase },
        podcast: { label: 'Podcast', color: '#ff9800', Icon: Mic },
        concierto: { label: 'Conciertos', color: '#e91e63', Icon: Music },
        rifa: { label: 'Rifas', color: '#4caf50', Icon: Ticket },
        beneficencia: { label: 'Beneficencia', color: '#00bcd4', Icon: Heart },
        streamer: { label: 'Streamers', color: '#673ab7', Icon: Gamepad2 },
        despacho: { label: '21 Black', color: '#607d8b', Icon: Briefcase },
        curso: { label: 'Cursos', color: '#ff5722', Icon: BookOpen },
    };
    return map[id] ?? map.venta_live;
}
