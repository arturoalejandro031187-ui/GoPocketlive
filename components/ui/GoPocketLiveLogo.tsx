import { Radio } from 'lucide-react';
import Link from 'next/link';

interface LogoProps {
    size?: 'sm' | 'md' | 'lg';
    showTagline?: boolean;
    linkTo?: string;
}

export function GoPocketLiveLogo({ size = 'md', showTagline = false, linkTo = '/' }: LogoProps) {
    const sizes = {
        sm: { circle: 'w-8 h-8', icon: 'w-4 h-4', text: 'text-base', live: 'text-base', tagline: 'text-[10px]' },
        md: { circle: 'w-10 h-10', icon: 'w-5 h-5', text: 'text-lg', live: 'text-lg', tagline: 'text-xs' },
        lg: { circle: 'w-14 h-14', icon: 'w-7 h-7', text: 'text-2xl', live: 'text-2xl', tagline: 'text-sm' },
    };
    const s = sizes[size];

    const content = (
        <div className="flex items-center gap-3">
            {/* Red circle with broadcast icon */}
            <div className={`${s.circle} rounded-full bg-red-600 flex items-center justify-center relative`}>
                {/* Signal waves */}
                <div className="absolute inset-0 rounded-full">
                    <svg viewBox="0 0 40 40" className="w-full h-full">
                        {/* Outer wave left */}
                        <path d="M8 12 C5 16, 5 24, 8 28" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
                        {/* Inner wave left */}
                        <path d="M12 15 C10 18, 10 22, 12 25" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
                        {/* Center dot */}
                        <circle cx="20" cy="20" r="3" fill="white" />
                        {/* Inner wave right */}
                        <path d="M28 15 C30 18, 30 22, 28 25" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.9" />
                        {/* Outer wave right */}
                        <path d="M32 12 C35 16, 35 24, 32 28" fill="none" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.7" />
                    </svg>
                </div>
            </div>
            {/* Text */}
            <div>
                <div className="flex items-baseline gap-0">
                    <span className={`${s.text} font-black text-gray-900 tracking-tight`}>GoPocket</span>
                    <span className={`${s.live} font-black tracking-tight bg-gradient-to-r from-orange-400 to-red-500 bg-clip-text text-transparent ml-1`}>Live</span>
                </div>
                {showTagline && (
                    <p className={`${s.tagline} text-gray-500 -mt-0.5`}>Transmite en vivo y vende directamente</p>
                )}
            </div>
        </div>
    );

    if (linkTo) {
        return <Link href={linkTo} className="inline-flex">{content}</Link>;
    }
    return content;
}
