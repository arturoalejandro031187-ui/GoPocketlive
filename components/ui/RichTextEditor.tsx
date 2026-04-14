'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
    Bold, Italic, Underline, Strikethrough, AlignLeft, AlignCenter, AlignRight,
    Link2, List, ListOrdered, Table, X, Smile, Heading1, Heading2, Heading3,
    Type, Palette, ImagePlus
} from 'lucide-react';

// ═══════════════════════════════════════════════════════════════════════════════
// RichTextEditor — WYSIWYG editor with full toolbar
// B, I, U, S, H1-H3, Lists, Alignment, Links, Emojis, Tables, Font Size, Color
// ═══════════════════════════════════════════════════════════════════════════════

interface Props {
    value: string;
    onChange: (html: string) => void;
    placeholder?: string;
    minHeight?: string;
    availableImages?: string[]; // New prop for gallery images
}

const EMOJIS = ['😊', '🎉', '🔥', '💰', '⭐', '❤️', '👏', '🎁', '💎', '✅', '🚀', '🛒', '💪', '📢', '🎯', '⚡', '🌟', '💥', '🎵', '👑'];

const FONT_SIZES = [
    { label: 'Pequeño', value: '2' },
    { label: 'Normal', value: '3' },
    { label: 'Grande', value: '4' },
    { label: 'Muy grande', value: '5' },
    { label: 'Enorme', value: '6' },
];

const COLORS = ['#000000', '#E91E63', '#F44336', '#FF9800', '#4CAF50', '#2196F3', '#9C27B0', '#607D8B', '#FFFFFF'];

export function RichTextEditor({ value, onChange, placeholder = 'Escribe aquí...', minHeight = '200px', availableImages = [] }: Props) {
    const editorRef = useRef<HTMLDivElement>(null);
    const [showEmojis, setShowEmojis] = useState(false);
    const [showSizes, setShowSizes] = useState(false);
    const [showColors, setShowColors] = useState(false);
    const [showGallery, setShowGallery] = useState(false);
    const [mode, setMode] = useState<'rich' | 'blocks'>('rich');

    // Fix cursor jumping: Only update DOM if the external value changed and is different from internal state
    useEffect(() => {
        if (editorRef.current && value !== editorRef.current.innerHTML) {
            editorRef.current.innerHTML = value || '';
        }
    }, [value]);

    const exec = useCallback((command: string, value?: string) => {
        document.execCommand(command, false, value);
        editorRef.current?.focus();
        handleChange();
    }, []);

    const handleChange = useCallback(() => {
        if (editorRef.current) {
            const currentHTML = editorRef.current.innerHTML;
            if (currentHTML !== value) {
                onChange(currentHTML);
            }
        }
    }, [onChange, value]);

    const insertTable = () => {
        const table = '<table style="border-collapse:collapse;width:100%;margin:8px 0"><tr><td style="border:1px solid #ddd;padding:8px">Celda 1</td><td style="border:1px solid #ddd;padding:8px">Celda 2</td></tr><tr><td style="border:1px solid #ddd;padding:8px">Celda 3</td><td style="border:1px solid #ddd;padding:8px">Celda 4</td></tr></table>';
        document.execCommand('insertHTML', false, table);
        handleChange();
    };

    const insertLink = () => {
        const url = prompt('URL del enlace:');
        if (url) exec('createLink', url);
    };

    const insertEmoji = (emoji: string) => {
        document.execCommand('insertText', false, emoji);
        setShowEmojis(false);
        handleChange();
    };

    const insertGalleryImage = (src: string) => {
        const img = `<br><img src="${src}" alt="" style="max-width:100%;border-radius:12px;margin:12px 0" /><br>`;
        document.execCommand('insertHTML', false, img);
        setShowGallery(false);
        handleChange();
    };

    const clearFormatting = () => {
        exec('removeFormat');
    };


    const ToolBtn = ({ onClick, active, children, title }: { onClick: () => void; active?: boolean; children: React.ReactNode; title?: string }) => (
        <button type="button" onClick={onClick} title={title}
            className={`p-1.5 rounded hover:bg-gray-200 transition-colors text-sm ${active ? 'bg-gray-200 text-gray-900' : 'text-gray-600'}`}>
            {children}
        </button>
    );

    return (
        <div className="border border-gray-300 rounded-xl overflow-hidden bg-white">
            {/* Mode toggle */}
            <div className="flex items-center justify-between px-3 pt-2">
                <span className="text-xs font-semibold text-gray-400">Descripción</span>
                <div className="flex gap-1">
                    <button type="button" onClick={() => setMode('rich')}
                        className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors ${mode === 'rich' ? 'bg-pink-600 text-white' : 'bg-gray-100 text-gray-500'}`}>
                        Editor Rico
                    </button>
                    <button type="button" onClick={() => setMode('blocks')}
                        className={`text-xs font-bold px-3 py-1 rounded-lg transition-colors ${mode === 'blocks' ? 'bg-gray-800 text-white' : 'bg-gray-100 text-gray-500'}`}>
                        Bloques
                    </button>
                </div>
            </div>

            {/* Toolbar */}
            <div className="flex flex-wrap items-center gap-0.5 px-2 py-1.5 border-b border-gray-200">
                {/* Text formatting */}
                <ToolBtn onClick={() => exec('bold')} title="Negrita"><span className="font-bold text-xs">B</span></ToolBtn>
                <ToolBtn onClick={() => exec('italic')} title="Cursiva"><span className="italic text-xs">I</span></ToolBtn>
                <ToolBtn onClick={() => exec('underline')} title="Subrayado"><span className="underline text-xs">U</span></ToolBtn>
                <ToolBtn onClick={() => exec('strikeThrough')} title="Tachado"><span className="line-through text-xs">S</span></ToolBtn>

                <div className="w-px h-5 bg-gray-200 mx-1" />

                {/* Headings */}
                <ToolBtn onClick={() => exec('formatBlock', 'h1')} title="Título 1"><span className="text-xs font-black">H1</span></ToolBtn>
                <ToolBtn onClick={() => exec('formatBlock', 'h2')} title="Título 2"><span className="text-xs font-bold">H2</span></ToolBtn>
                <ToolBtn onClick={() => exec('formatBlock', 'h3')} title="Título 3"><span className="text-xs font-semibold">H3</span></ToolBtn>

                <div className="w-px h-5 bg-gray-200 mx-1" />

                {/* Lists */}
                <ToolBtn onClick={() => exec('insertUnorderedList')} title="Lista">• List</ToolBtn>
                <ToolBtn onClick={() => exec('insertOrderedList')} title="Lista numerada">1. List</ToolBtn>

                <div className="w-px h-5 bg-gray-200 mx-1" />

                {/* Font size dropdown */}
                <div className="relative">
                    <ToolBtn onClick={() => { setShowSizes(!showSizes); setShowEmojis(false); setShowColors(false); setShowGallery(false); }} title="Tamaño">
                        <span className="text-xs">Tam. ▾</span>
                    </ToolBtn>
                    {showSizes && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-20 py-1 min-w-[120px]">
                            {FONT_SIZES.map(s => (
                                <button key={s.value} type="button" onClick={() => { exec('fontSize', s.value); setShowSizes(false); }}
                                    className="block w-full text-left px-3 py-1.5 text-xs hover:bg-gray-100 text-gray-700">{s.label}</button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Font color */}
                <div className="relative">
                    <ToolBtn onClick={() => { setShowColors(!showColors); setShowEmojis(false); setShowSizes(false); setShowGallery(false); }} title="Color">
                        <span className="text-sm font-black">A</span>
                    </ToolBtn>
                    {showColors && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-20 p-2 flex gap-1 flex-wrap w-[140px]">
                            {COLORS.map(c => (
                                <button key={c} type="button" onClick={() => { exec('foreColor', c); setShowColors(false); }}
                                    className="w-6 h-6 rounded border border-gray-200 hover:scale-110 transition-transform"
                                    style={{ backgroundColor: c }} />
                            ))}
                        </div>
                    )}
                </div>

                <div className="w-px h-5 bg-gray-200 mx-1" />

                {/* Alignment */}
                <ToolBtn onClick={() => exec('justifyLeft')} title="Izquierda">Izquierda</ToolBtn>
                <ToolBtn onClick={() => exec('justifyCenter')} title="Centro">Centro</ToolBtn>
                <ToolBtn onClick={() => exec('justifyRight')} title="Derecha">Derecha</ToolBtn>

                <div className="w-px h-5 bg-gray-200 mx-1" />

                {/* Link */}
                <ToolBtn onClick={insertLink} title="Enlace"><Link2 className="w-3.5 h-3.5" /></ToolBtn>

                {/* Emoji */}
                <div className="relative">
                    <ToolBtn onClick={() => { setShowEmojis(!showEmojis); setShowSizes(false); setShowColors(false); setShowGallery(false); }} title="Emojis">
                        <span className="text-sm">😊</span>
                    </ToolBtn>
                    {showEmojis && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-20 p-2 flex gap-1 flex-wrap w-[200px]">
                            {EMOJIS.map(e => (
                                <button key={e} type="button" onClick={() => insertEmoji(e)}
                                    className="text-lg p-0.5 hover:bg-gray-100 rounded">{e}</button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Table */}
                <ToolBtn onClick={insertTable} title="Tabla"><span className="text-xs">Tabla</span></ToolBtn>

                {/* Gallery Image Picker */}
                <div className="relative">
                    <ToolBtn onClick={() => { setShowGallery(!showGallery); setShowEmojis(false); setShowSizes(false); setShowColors(false); }} title="Insertar imagen de galería">
                        <ImagePlus className="w-3.5 h-3.5" />
                    </ToolBtn>
                    {showGallery && (
                        <div className="absolute top-full left-0 mt-1 bg-white border border-gray-200 rounded-lg shadow-xl z-50 p-2 flex gap-2 flex-wrap w-[240px] max-h-[300px] overflow-y-auto">
                            <div className="w-full text-[10px] font-bold text-gray-400 uppercase mb-1">Elegir de galería</div>
                            {availableImages.length === 0 ? (
                                <div className="text-[10px] text-gray-400 py-4 text-center w-full">Sube imágenes abajo primero</div>
                            ) : (
                                availableImages.map((src, i) => (
                                    <button key={i} type="button" onClick={() => insertGalleryImage(src)}
                                        className="w-14 h-14 rounded-lg overflow-hidden border border-gray-200 hover:border-pink-500 hover:scale-105 transition-all">
                                        <img src={src} alt="" className="w-full h-full object-cover" />
                                    </button>
                                ))
                            )}
                        </div>
                    )}
                </div>

                {/* Clear */}
                <ToolBtn onClick={clearFormatting} title="Limpiar formato"><X className="w-3.5 h-3.5 text-red-400" /></ToolBtn>
            </div>

            {/* Editor area */}
            <div
                ref={editorRef}
                contentEditable
                suppressContentEditableWarning
                dir="ltr"
                onInput={handleChange}
                onBlur={handleChange}
                className="px-4 py-3 text-sm text-gray-900 outline-none overflow-y-auto"
                style={{ minHeight, direction: 'ltr', unicodeBidi: 'plaintext', textAlign: 'left' }}
                data-placeholder={placeholder}
            />

            <style>{`
                [contenteditable]:empty:before {
                    content: attr(data-placeholder);
                    color: #9ca3af;
                    pointer-events: none;
                }
                [contenteditable] h1 { font-size: 1.5em; font-weight: 800; margin: 0.3em 0; }
                [contenteditable] h2 { font-size: 1.25em; font-weight: 700; margin: 0.3em 0; }
                [contenteditable] h3 { font-size: 1.1em; font-weight: 600; margin: 0.3em 0; }
                [contenteditable] ul { list-style: disc; padding-left: 1.5em; }
                [contenteditable] ol { list-style: decimal; padding-left: 1.5em; }
                [contenteditable] a { color: #e91e63; text-decoration: underline; }
                [contenteditable] table { border-collapse: collapse; width: 100%; }
                [contenteditable] td { border: 1px solid #ddd; padding: 6px 8px; }
                [contenteditable] img { max-width: 100%; border-radius: 12px; margin: 12px 0; display: block; }
            `}</style>
        </div>
    );
}
