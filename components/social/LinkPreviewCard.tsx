'use client';

import Link from 'next/link';
import type { LinkPreviewRecord } from '@/lib/link-preview/types';
import { toInternalNavigationPath } from '@/lib/web/internalLivePath';

export function LinkPreviewCard({
    preview,
    className = '',
}: {
    preview: LinkPreviewRecord | null | undefined;
    className?: string;
}) {
    if (!preview?.url) return null;
    const title = preview.title?.trim() || preview.site_name?.trim() || preview.url;
    const internal = toInternalNavigationPath(preview.url);
    const shellClass = `block overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm hover:bg-gray-50/90 transition-colors ${className}`;

    if (internal) {
        return (
            <Link href={internal} className={shellClass}>
            {preview.image ? (
                <div className="aspect-[1.91/1] w-full bg-gray-100 overflow-hidden">
                    <img
                        src={preview.image}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                    />
                </div>
            ) : null}
                <div className="p-3 text-left">
                    {preview.site_name ? (
                        <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold mb-0.5 truncate">
                            {preview.site_name}
                        </p>
                    ) : null}
                    <p className="text-sm font-semibold text-gray-900 line-clamp-2">{title}</p>
                    {preview.description ? (
                        <p className="text-xs text-gray-500 mt-1 line-clamp-2">{preview.description}</p>
                    ) : null}
                </div>
            </Link>
        );
    }

    return (
        <a
            href={preview.url}
            target="_blank"
            rel="noopener noreferrer"
            className={shellClass}
        >
            {preview.image ? (
                <div className="aspect-[1.91/1] w-full bg-gray-100 overflow-hidden">
                    <img
                        src={preview.image}
                        alt=""
                        className="h-full w-full object-cover"
                        loading="lazy"
                        decoding="async"
                    />
                </div>
            ) : null}
            <div className="p-3 text-left">
                {preview.site_name ? (
                    <p className="text-[10px] uppercase tracking-wide text-gray-400 font-bold mb-0.5 truncate">
                        {preview.site_name}
                    </p>
                ) : null}
                <p className="text-sm font-semibold text-gray-900 line-clamp-2">{title}</p>
                {preview.description ? (
                    <p className="text-xs text-gray-500 mt-1 line-clamp-2">{preview.description}</p>
                ) : null}
            </div>
        </a>
    );
}
