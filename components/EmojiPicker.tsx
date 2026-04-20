'use client';

import { useState, useRef, useEffect, useLayoutEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

const EMOJI_CATEGORIES = {
  'Frecuentes': ['😊', '👍', '❤️', '✅', '🎉', '🙏', '😍', '🔥', '💯', '⭐'],
  'Caras': ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉', '😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '😚', '😙', '😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔'],
  'Gestos': ['👋', '🤚', '🖐', '✋', '🖖', '👌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈', '👉', '👆', '🖕', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏'],
  'Objetos': ['💎', '👑', '🎁', '🎀', '🎊', '🎈', '🎉', '🏆', '🥇', '🥈', '🥉', '⚽', '🏀', '🏈', '⚾', '🎾', '🏐', '🏉', '🎱', '🏓', '🏸', '🥊', '🥋', '🎯', '🎮', '🎰', '🎲', '🃏', '🀄', '🎴'],
  'Símbolos': ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝', '💟', '☮️', '✝️', '☪️', '🕉', '☸️', '✡️', '🔯', '🕎', '☯️', '☦️', '🛐'],
};

type EmojiPickerProps = {
  onEmojiSelect: (emoji: string) => void;
  className?: string;
  popupClassName?: string;
};

const PANEL_MAX_HEIGHT_PX = 320;
const EDGE = 8;
const MIN_OPEN_HEIGHT = 140;

export function EmojiPicker({ onEmojiSelect, className = '', popupClassName = '' }: EmojiPickerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<keyof typeof EMOJI_CATEGORIES>('Frecuentes');
  const [panelPos, setPanelPos] = useState<{ top: number; left: number; width: number; maxHeight: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const alignRight = popupClassName.includes('right-0');

  const updatePosition = useCallback(() => {
    if (!isOpen || !buttonRef.current) return;
    const r = buttonRef.current.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.min(380, Math.max(280, vw - 16));
    let left = alignRight ? r.right - width : r.left;
    left = Math.max(EDGE, Math.min(left, vw - width - EDGE));

    const roomBelow = vh - r.bottom - EDGE - EDGE;
    const roomAbove = r.top - EDGE - EDGE;

    // Por defecto debajo del botón (más natural en comentarios / chat). Nunca anclar al borde superior de la ventana.
    let top: number;
    let maxHeight: number;

    if (roomBelow >= MIN_OPEN_HEIGHT || roomBelow >= roomAbove) {
      top = r.bottom + EDGE;
      maxHeight = Math.min(PANEL_MAX_HEIGHT_PX, roomBelow);
    } else {
      maxHeight = Math.min(PANEL_MAX_HEIGHT_PX, roomAbove);
      top = r.top - maxHeight - EDGE;
      if (top < EDGE) {
        top = EDGE;
        maxHeight = Math.min(maxHeight, Math.max(80, r.top - EDGE * 2));
      }
    }

    setPanelPos({ top, left, width, maxHeight });
  }, [isOpen, alignRight]);

  useLayoutEffect(() => {
    updatePosition();
  }, [updatePosition, activeCategory, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onScrollOrResize = () => updatePosition();
    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);
    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isOpen, updatePosition]);

  useEffect(() => {
    const handleClickOutside = (event: PointerEvent) => {
      const t = event.target as Node;
      if (buttonRef.current?.contains(t)) return;
      if (panelRef.current?.contains(t)) return;
      setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('pointerdown', handleClickOutside);
      return () => document.removeEventListener('pointerdown', handleClickOutside);
    }
  }, [isOpen]);

  const handleEmojiClick = (emoji: string) => {
    onEmojiSelect(emoji);
  };

  const panel = isOpen && panelPos && typeof document !== 'undefined' && (
    <div
      ref={panelRef}
      className="fixed z-[10050] rounded-2xl border border-gray-200 bg-white shadow-2xl ring-1 ring-black/10 flex flex-col overflow-hidden"
      style={{
        top: panelPos.top,
        left: panelPos.left,
        width: panelPos.width,
        maxHeight: panelPos.maxHeight,
      }}
      role="dialog"
      aria-label="Selector de emojis"
    >
      <div className="flex shrink-0 border-b border-gray-100 overflow-x-auto">
        {Object.keys(EMOJI_CATEGORIES).map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => setActiveCategory(category as keyof typeof EMOJI_CATEGORIES)}
            className={`flex-shrink-0 px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap touch-manipulation ${
              activeCategory === category ? 'bg-brand-pink text-white' : 'text-gray-700 hover:bg-gray-50'
            }`}
          >
            {category}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
        <div className="grid grid-cols-8 gap-1.5 sm:gap-2">
          {EMOJI_CATEGORIES[activeCategory].map((emoji, idx) => (
            <button
              key={`${activeCategory}-${idx}`}
              type="button"
              onClick={() => handleEmojiClick(emoji)}
              className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-xl text-lg sm:text-xl hover:bg-gray-100 active:bg-gray-200 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-pink touch-manipulation"
              title={emoji}
            >
              {emoji}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  return (
    <div className={`relative ${className}`}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setIsOpen((v) => !v)}
        className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-lg shadow-sm ring-1 ring-black/10 hover:bg-gray-50 focus:outline-none focus:ring-2 focus:ring-brand-pink touch-manipulation"
        title="Agregar emoji"
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        😊
      </button>

      {panel ? createPortal(panel, document.body) : null}
    </div>
  );
}
