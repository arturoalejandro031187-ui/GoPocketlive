'use client';

import React from 'react';
import Link from 'next/link';
import { 
    PREMIUM_EMOJI_REGEX, 
    resolvePremiumEmoji 
} from '@/lib/social/premiumEmojis';

interface FormattedTextProps {
    text: string;
    className?: string;
    emojiSize?: string; // e.g. "2em"
}

export function FormattedText({ text, className, emojiSize = '2em' }: FormattedTextProps) {
    if (!text) return null;

    // Dividir por menciones, URLs y stickers premium [s:pack:name]
    const parts = text.split(/(@[A-Za-z0-9_.]+|https?:\/\/[^\s]+|\[s:[a-z0-9-]+:[^\]]+\])/g);

    return (
        <div className={className}>
            {parts.map((part, i) => {
                // Premium Emoji
                if (part.startsWith('[s:') && part.endsWith(']')) {
                    const match = part.match(PREMIUM_EMOJI_REGEX);
                    if (match) {
                        const cleanMatch = part.replace(/[\[\]]/g, '').split(':');
                        const packId = cleanMatch[1];
                        const reactionName = cleanMatch[2];
                        const emoji = resolvePremiumEmoji(packId, reactionName);
                        if (emoji) {
                            return (
                                <img
                                    key={i}
                                    src={emoji.image}
                                    alt={emoji.name}
                                    style={{ height: emojiSize }}
                                    className="inline-block w-auto align-middle mx-1 object-contain"
                                    title={emoji.name}
                                />
                            );
                        }
                    }
                }

                // Mention
                if (part.startsWith('@') && part.length > 1) {
                    const nickname = part
                        .slice(1)
                        .replace(/^@+/, '')
                        .replace(/[.,!?;:]+$/g, '');
                    if (!nickname) return <span key={i}>{part}</span>;
                    return (
                        <Link
                            key={i}
                            href={`/perfil/${encodeURIComponent(nickname)}`}
                            className="text-blue-500 font-semibold hover:underline bg-blue-50 px-0.5 rounded transition-colors"
                            title={`Ver perfil de @${nickname}`}
                        >
                            {part}
                        </Link>
                    );
                }

                // URL
                if (part.startsWith('http')) {
                    return (
                        <a 
                            key={i} 
                            href={part} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            className="text-blue-500 hover:underline break-all"
                        >
                            {part}
                        </a>
                    );
                }

                // Regular Text
                return <span key={i}>{part}</span>;
            })}
        </div>
    );
}
