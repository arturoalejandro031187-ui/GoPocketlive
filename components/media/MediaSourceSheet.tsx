'use client';

/**
 * Panel inferior para elegir galería o cámara (iOS / Android / táctil).
 */
export function MediaSourceSheet({
    open,
    title = 'Elegir origen',
    onClose,
    onPickGallery,
    onPickCamera,
    /** Si se define (p. ej. historias en móvil), se muestran dos botones de cámara: foto y video. `accept`+`capture` mixtos suelen abrir solo foto en Android. */
    onPickCameraVideo,
}: {
    open: boolean;
    title?: string;
    onClose: () => void;
    onPickGallery: () => void;
    onPickCamera: () => void;
    onPickCameraVideo?: () => void;
}) {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[298] flex flex-col justify-end" role="dialog" aria-modal="true" aria-label={title}>
            <button
                type="button"
                className="absolute inset-0 bg-black/50"
                aria-label="Cerrar"
                onClick={onClose}
            />
            <div
                className="relative bg-white rounded-t-2xl px-4 pt-3 shadow-xl border-t border-gray-100"
                style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom, 1rem))' }}
            >
                <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-gray-200" aria-hidden />
                <p className="text-center text-sm font-bold text-gray-800 mb-3">{title}</p>
                <div className="flex flex-col gap-2">
                    <button
                        type="button"
                        className="w-full py-3.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-900 text-[15px] font-semibold active:scale-[0.99] transition-transform"
                        onClick={() => {
                            onPickGallery();
                            onClose();
                        }}
                    >
                        Galería o archivos
                    </button>
                    {onPickCameraVideo ? (
                        <>
                            <button
                                type="button"
                                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-[15px] font-bold active:scale-[0.99] transition-transform"
                                onClick={() => {
                                    onPickCamera();
                                    onClose();
                                }}
                            >
                                Cámara — foto
                            </button>
                            <button
                                type="button"
                                className="w-full py-3.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-[15px] font-bold active:scale-[0.99] transition-transform"
                                onClick={() => {
                                    onPickCameraVideo();
                                    onClose();
                                }}
                            >
                                Cámara — video
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-[15px] font-bold active:scale-[0.99] transition-transform"
                            onClick={() => {
                                onPickCamera();
                                onClose();
                            }}
                        >
                            Cámara
                        </button>
                    )}
                    <button
                        type="button"
                        className="w-full py-3 text-gray-500 text-sm font-medium"
                        onClick={onClose}
                    >
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
}
