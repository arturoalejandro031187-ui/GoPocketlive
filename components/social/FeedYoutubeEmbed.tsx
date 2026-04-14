'use client';

/** YouTube incrustado en el feed social (posts). */
export function FeedYoutubeEmbed({ videoId }: { videoId: string }) {
    const id = String(videoId || '').trim();
    if (!id) return null;
    return (
        <div className="mt-3 relative w-full aspect-video max-h-[min(70vh,520px)] rounded-xl overflow-hidden bg-black shadow-sm flex-shrink-0">
            <iframe
                title="YouTube"
                className="absolute inset-0 h-full w-full"
                src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}?rel=0&modestbranding=1`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                allowFullScreen
                loading="lazy"
            />
        </div>
    );
}
