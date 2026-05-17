'use client';

import { useState, useRef, useCallback } from 'react';
import { Maximize2, Minimize2, Move } from 'lucide-react';

interface BoardVideoLayoutProps {
    /** The live video content (camera) */
    cameraContent: React.ReactNode;
    /** The board content (e.g. BingoFullStage) */
    boardContent: React.ReactNode;
    /** Layout mode selected by host */
    layoutMode: 'board-fullscreen-video-pip' | 'video-fullscreen-board-pip' | 'board-only' | 'sidebar' | 'video-only' | string;
    /** Video filter */
    videoFilter?: string;
    /** Any other overlays */
    children?: React.ReactNode;
}

export function BoardVideoLayout({
    cameraContent,
    boardContent,
    layoutMode,
    videoFilter,
    children
}: BoardVideoLayoutProps) {
    const [pipMinimized, setPipMinimized] = useState(false);

    // Draggable PiP state
    const pipRef = useRef<HTMLDivElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const dragState = useRef({ dragging: false, startX: 0, startY: 0, origX: 0, origY: 0 });
    const [pipPos, setPipPos] = useState<{ x: number; y: number } | null>(null);

    const onPointerDown = useCallback((e: React.PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        const pip = pipRef.current;
        const container = containerRef.current;
        if (!pip || !container) return;

        const pipRect = pip.getBoundingClientRect();
        const containerRect = container.getBoundingClientRect();

        dragState.current = {
            dragging: true,
            startX: e.clientX,
            startY: e.clientY,
            origX: pipRect.left - containerRect.left,
            origY: pipRect.top - containerRect.top,
        };
        pip.setPointerCapture(e.pointerId);
    }, []);

    const onPointerMove = useCallback((e: React.PointerEvent) => {
        if (!dragState.current.dragging) return;
        e.preventDefault();
        const container = containerRef.current;
        const pip = pipRef.current;
        if (!container || !pip) return;

        const containerRect = container.getBoundingClientRect();
        const pipW = pip.offsetWidth;
        const pipH = pip.offsetHeight;

        let newX = dragState.current.origX + (e.clientX - dragState.current.startX);
        let newY = dragState.current.origY + (e.clientY - dragState.current.startY);

        newX = Math.max(0, Math.min(newX, containerRect.width - pipW));
        newY = Math.max(0, Math.min(newY, containerRect.height - pipH));

        setPipPos({ x: newX, y: newY });
    }, []);

    const onPointerUp = useCallback(() => {
        dragState.current.dragging = false;
    }, []);

    if (layoutMode === 'sidebar' || layoutMode === 'video-only') {
        return (
            <div className="w-full h-full min-h-0 min-w-0 relative bg-black" style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}>
                {cameraContent}
                {children}
            </div>
        );
    }

    if (layoutMode === 'board-only') {
        return (
            <div className="w-full h-full min-h-0 min-w-0 relative bg-gray-950 isolate overflow-hidden">
                {boardContent}
                {children}
            </div>
        );
    }

    const isBoardMain = layoutMode === 'board-fullscreen-video-pip';
    const mainContent = isBoardMain ? boardContent : <div className="w-full h-full" style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}>{cameraContent}</div>;
    const pipContent = isBoardMain ? <div className="w-full h-full bg-black" style={{ filter: videoFilter && videoFilter !== 'none' ? videoFilter : undefined }}>{cameraContent}</div> : boardContent;

    return (
        <div ref={containerRef} className="w-full h-full min-h-0 min-w-0 relative bg-black isolate overflow-hidden">
            {/* Main Area */}
            <div className="absolute inset-0">
                {mainContent}
            </div>

            {/* PiP Overlay — minimizado: sin drag global (evita robar el toque en móvil); tap expande; barra siempre visible en táctil/minimizado */}
            <div
                ref={pipRef}
                onPointerDown={pipMinimized ? undefined : onPointerDown}
                onPointerMove={pipMinimized ? undefined : onPointerMove}
                onPointerUp={pipMinimized ? undefined : onPointerUp}
                onClick={pipMinimized ? () => setPipMinimized(false) : undefined}
                role={pipMinimized ? 'button' : undefined}
                tabIndex={pipMinimized ? 0 : undefined}
                aria-label={pipMinimized ? 'Expandir ventana flotante' : undefined}
                onKeyDown={
                    pipMinimized
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setPipMinimized(false);
                            }
                        }
                        : undefined
                }
                className={`absolute z-[100] ${pipMinimized ? 'w-16 h-16' : 'w-[260px] h-[195px] lg:w-[320px] lg:h-[240px]'} rounded-2xl overflow-hidden shadow-2xl shadow-black/80 ring-2 ring-white/10 hover:ring-white/30 group select-none ${pipMinimized ? '' : 'touch-none'} transition-shadow`}
                style={{
                    left: pipPos ? `${pipPos.x}px` : 'auto',
                    top: pipPos ? `${pipPos.y}px` : 'auto',
                    right: pipPos ? 'auto' : '16px',
                    bottom: pipPos ? 'auto' : '16px',
                    cursor: pipMinimized ? 'pointer' : 'grab',
                    backdropFilter: 'blur(8px)',
                    backgroundColor: 'rgba(0,0,0,0.85)',
                }}
            >
                {!pipMinimized && pipContent}

                {pipMinimized && (
                    <div className="w-full h-full bg-gray-900 flex items-center justify-center">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-teal-500 flex items-center justify-center text-white shadow-lg animate-pulse">
                            {isBoardMain ? String.fromCodePoint(0x1F4F9) : '🎮'}
                        </div>
                    </div>
                )}

                {/* PiP Controls — sin depender solo de hover (móvil/tablet no tienen hover) */}
                <div
                    className={`absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/80 via-black/40 to-transparent transition-opacity duration-200 pointer-events-none flex items-end p-2 ${
                        pipMinimized ? 'opacity-100' : 'opacity-100 max-md:opacity-100 md:opacity-0 md:group-hover:opacity-100'
                    }`}
                >
                    <div className="flex items-center justify-between w-full pointer-events-auto">
                        <div className="flex items-center gap-1.5 opacity-60">
                            <Move className="w-3.5 h-3.5 text-white" />
                            <span className="text-[9px] font-bold text-white uppercase tracking-wider">Arrastra</span>
                        </div>
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setPipMinimized(!pipMinimized); }}
                            onPointerDown={(e) => e.stopPropagation()}
                            className="p-1.5 bg-black/60 hover:bg-black/80 rounded-lg text-white/80 hover:text-white transition-all shadow border border-white/10"
                            title={pipMinimized ? 'Expandir' : 'Minimizar'}
                        >
                            {pipMinimized ? <Maximize2 className="w-3.5 h-3.5" /> : <Minimize2 className="w-3.5 h-3.5" />}
                        </button>
                    </div>
                </div>
            </div>

            {children}
        </div>
    );
}
