/**
 * Marca única en todo el ecosistema live: siempre "GoPocket" + badge "LIVE"
 * (no usar TV / Meet / Studio en cabeceras de live).
 */
export function GoPocketLiveBrand({
    variant = 'header',
    className = '',
    /** Texto oscuro sobre fondos claros (shell / estudio web). */
    tone = 'onDark',
}: {
    variant?: 'header' | 'splash';
    className?: string;
    tone?: 'onDark' | 'onLight';
}) {
    const liveBadge = (
        <span className="text-red-500 uppercase font-black px-1.5 bg-red-500/10 rounded ml-1">LIVE</span>
    );

    const nameClass =
        tone === 'onLight'
            ? 'text-gray-900 font-bold tracking-wide'
            : 'text-white font-bold tracking-wide';

    if (variant === 'splash') {
        return (
            <span
                className={`inline-flex flex-wrap items-center text-2xl font-black tracking-tight ${tone === 'onLight' ? 'text-gray-900' : 'text-white'} ${className}`}
            >
                GoPocket{liveBadge}
            </span>
        );
    }

    return (
        <span className={`${nameClass} ${className}`}>
            GoPocket{liveBadge}
        </span>
    );
}
