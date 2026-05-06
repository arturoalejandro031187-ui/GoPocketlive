'use client';

import React from 'react';
import Link from 'next/link';
import { toInternalNavigationPath } from '@/lib/web/internalLivePath';

interface FormattedTextProps {
    text: string;
    className?: string;
}

export function FormattedText({ text, className }: FormattedTextProps) {
    if (!text) return null;

    // Dividir por menciones y URLs
    const parts = text.split(/(@[A-Za-z0-9_.]+|https?:\/\/[^\s]+)/g);

    return (
        <div className={className}>
            {parts.map((part, i) => {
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
                    const internal = toInternalNavigationPath(part);
                    if (internal) {
                        return (
                            <Link
                                key={i}
                                href={internal}
                                className="text-blue-500 hover:underline break-all"
                            >
                                {part}
                            </Link>
                        );
                    }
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
