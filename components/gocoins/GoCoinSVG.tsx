export function GoCoinSVG({ size = 64, className = '' }: { size?: number; className?: string }) {
    return (
        <svg width={size} height={size} viewBox="0 0 120 120" fill="none" xmlns="http://www.w3.org/2000/svg" className={className}>
            {/* Outer glow */}
            <defs>
                <radialGradient id="gcGlow" cx="50%" cy="40%" r="55%">
                    <stop offset="0%" stopColor="#FFD700" stopOpacity="0.4" />
                    <stop offset="100%" stopColor="#FFD700" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="gcBody" x1="20%" y1="0%" x2="80%" y2="100%">
                    <stop offset="0%" stopColor="#FFE066" />
                    <stop offset="25%" stopColor="#FFD700" />
                    <stop offset="50%" stopColor="#FFC107" />
                    <stop offset="75%" stopColor="#FFB300" />
                    <stop offset="100%" stopColor="#FF8F00" />
                </linearGradient>
                <linearGradient id="gcRim" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#FFECB3" />
                    <stop offset="50%" stopColor="#FFD54F" />
                    <stop offset="100%" stopColor="#FF8F00" />
                </linearGradient>
                <linearGradient id="gcInner" x1="30%" y1="10%" x2="70%" y2="90%">
                    <stop offset="0%" stopColor="#FFF8E1" />
                    <stop offset="30%" stopColor="#FFE082" />
                    <stop offset="70%" stopColor="#FFB300" />
                    <stop offset="100%" stopColor="#E65100" />
                </linearGradient>
                <linearGradient id="gcShine" x1="30%" y1="0%" x2="70%" y2="100%">
                    <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.7" />
                    <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
                </linearGradient>
                <filter id="gcShadow" x="-20%" y="-10%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="4" stdDeviation="6" floodColor="#FF8F00" floodOpacity="0.35" />
                </filter>
                <filter id="gcInnerShadow" x="-5%" y="-5%" width="110%" height="110%">
                    <feDropShadow dx="0" dy="1" stdDeviation="2" floodColor="#BF360C" floodOpacity="0.2" />
                </filter>
            </defs>

            {/* Background glow */}
            <circle cx="60" cy="60" r="58" fill="url(#gcGlow)" />

            {/* Main coin body with shadow */}
            <g filter="url(#gcShadow)">
                {/* Outer rim - 3D edge effect */}
                <circle cx="60" cy="62" r="50" fill="#B8860B" />
                <circle cx="60" cy="60" r="50" fill="url(#gcRim)" />
                
                {/* Inner rim groove */}
                <circle cx="60" cy="60" r="46" fill="none" stroke="#DAA520" strokeWidth="1.5" opacity="0.6" />
                
                {/* Coin face */}
                <circle cx="60" cy="60" r="43" fill="url(#gcBody)" />
                
                {/* Inner decorative ring */}
                <circle cx="60" cy="60" r="38" fill="none" stroke="url(#gcInner)" strokeWidth="1" opacity="0.5" />
                
                {/* Decorative dots around edge */}
                {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((angle) => {
                    const rad = (angle * Math.PI) / 180;
                    const cx = 60 + 40 * Math.cos(rad);
                    const cy = 60 + 40 * Math.sin(rad);
                    return <circle key={angle} cx={cx} cy={cy} r="1.5" fill="#DAA520" opacity="0.6" />;
                })}
            </g>

            {/* "G" letter - bold, premium */}
            <g filter="url(#gcInnerShadow)">
                <text
                    x="60"
                    y="68"
                    textAnchor="middle"
                    dominantBaseline="middle"
                    fontFamily="'Georgia', 'Times New Roman', serif"
                    fontSize="38"
                    fontWeight="bold"
                    fill="url(#gcInner)"
                    stroke="#BF360C"
                    strokeWidth="0.5"
                    opacity="0.9"
                >
                    G
                </text>
            </g>

            {/* Small coin symbol */}
            <circle cx="76" cy="50" r="6" fill="none" stroke="url(#gcInner)" strokeWidth="1.2" opacity="0.7" />
            <text x="76" y="53" textAnchor="middle" dominantBaseline="middle" fontFamily="sans-serif" fontSize="8" fontWeight="bold" fill="#BF360C" opacity="0.6">c</text>

            {/* Top highlight / shine */}
            <ellipse cx="48" cy="38" rx="22" ry="14" fill="url(#gcShine)" transform="rotate(-15 48 38)" />

            {/* Small star sparkle */}
            <g opacity="0.8">
                <circle cx="78" cy="32" r="2" fill="white" />
                <line x1="78" y1="28" x2="78" y2="36" stroke="white" strokeWidth="0.8" />
                <line x1="74" y1="32" x2="82" y2="32" stroke="white" strokeWidth="0.8" />
            </g>
        </svg>
    );
}
