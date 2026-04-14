import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Loader2 } from 'lucide-react';

export interface MentionUser {
    id: string;
    nickname: string | null;
    full_name: string | null;
    avatar_url: string | null;
}

function normalizeMentionNickname(user: MentionUser) {
    const raw = user.nickname || user.full_name?.replace(/\s+/g, '') || `usuario_${user.id.slice(0, 4)}`;
    // Evita @@nick y caracteres raros que rompen rutas.
    return raw.replace(/^@+/, '').replace(/[^A-Za-z0-9_.]/g, '');
}

export function useMentionAutocomplete(
    token: string | null,
    text: string,
    setText: (val: string) => void,
    inputRef: React.RefObject<HTMLInputElement | HTMLTextAreaElement>
) {
    const [showMenu, setShowMenu] = useState(false);
    const [users, setUsers] = useState<MentionUser[]>([]);
    const [loading, setLoading] = useState(false);
    const [focusedIndex, setFocusedIndex] = useState(0);
    
    // Tracks the exact location of the word we're autocompleting
    const [matchInfo, setMatchInfo] = useState<{ start: number, query: string } | null>(null);

    const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);

    const searchUsers = async (query: string) => {
        if (!token) return;
        setLoading(true);
        try {
            const res = await fetch(`/api/social/search-users?q=${encodeURIComponent(query)}`, {
                headers: { Authorization: `Bearer ${token}` }
            });
            const data = await res.json();
            if (data.users) {
                setUsers(data.users);
                setFocusedIndex(0);
                if (data.users.length > 0) setShowMenu(true);
                else setShowMenu(false);
            }
        } catch (e) {
            console.error('Failed to fetch users', e);
        } finally {
            setLoading(false);
        }
    };

    const handleTextChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const val = e.target.value;
        setText(val);

        const cursorPosition = e.target.selectionStart || 0;
        const textBeforeCursor = val.slice(0, cursorPosition);
        
        // Find the last word before the cursor
        const words = textBeforeCursor.split(/\s/);
        const lastWord = words[words.length - 1];

        if (lastWord.startsWith('@') && lastWord.length > 1) {
            const query = lastWord.slice(1);
            
            // Calculate start position of this word
            const startIdx = cursorPosition - lastWord.length;
            setMatchInfo({ start: startIdx, query });
            
            if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
            searchTimeoutRef.current = setTimeout(() => {
                searchUsers(query);
            }, 300);
            
            // Show loading menu if we don't have results yet
            if (users.length === 0 && !showMenu) setShowMenu(true);
            
        } else {
            setShowMenu(false);
            setMatchInfo(null);
            if (searchTimeoutRef.current) clearTimeout(searchTimeoutRef.current);
        }
    };

    const insertMention = (user: MentionUser) => {
        if (!matchInfo || !inputRef.current) return;

        const nickname = normalizeMentionNickname(user);
        const insertion = `@${nickname} `;
        
        const textBefore = text.slice(0, matchInfo.start);
        // We find where the current word ends (next space or end of string)
        let textAfter = text.slice(matchInfo.start);
        const endOfWordMatch = textAfter.match(/\s/);
        if (endOfWordMatch && endOfWordMatch.index !== undefined) {
            textAfter = textAfter.slice(endOfWordMatch.index);
        } else {
            textAfter = '';
        }

        const newText = textBefore + insertion + textAfter;
        setText(newText);
        setShowMenu(false);
        setMatchInfo(null);
        
        // Return focus and move cursor
        setTimeout(() => {
            if (inputRef.current) {
                inputRef.current.focus();
                const newPos = textBefore.length + insertion.length;
                inputRef.current.setSelectionRange(newPos, newPos);
            }
        }, 50);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        if (!showMenu) return;

        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setFocusedIndex(i => (i + 1) % users.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setFocusedIndex(i => (i - 1 + users.length) % users.length);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (users[focusedIndex]) {
                insertMention(users[focusedIndex]);
            }
        } else if (e.key === 'Escape') {
            e.preventDefault();
            setShowMenu(false);
        }
    };

    return {
        showMenu,
        users,
        loading,
        focusedIndex,
        handleTextChange,
        handleKeyDown,
        insertMention
    };
}

export function MentionDropdown({ 
    showMenu, 
    users, 
    loading, 
    focusedIndex, 
    onSelect 
}: { 
    showMenu: boolean, 
    users: MentionUser[], 
    loading: boolean, 
    focusedIndex: number, 
    onSelect: (u: MentionUser) => void 
}) {
    if (!showMenu) return null;

    return (
        <div className="absolute z-50 bottom-full left-0 mb-2 w-64 bg-white border border-gray-100 shadow-xl rounded-2xl py-2 overflow-hidden animate-in zoom-in-95 duration-100">
            {loading && users.length === 0 ? (
                <div className="px-4 py-3 flex items-center justify-center text-gray-400">
                    <Loader2 className="w-5 h-5 animate-spin" />
                </div>
            ) : users.length === 0 ? (
                <div className="px-4 py-3 text-sm text-gray-400 text-center">
                    No se encontraron usuarios
                </div>
            ) : (
                <div className="max-h-60 overflow-y-auto no-scrollbar">
                    {users.map((u, i) => (
                        <button
                            key={u.id}
                            onClick={(e) => { e.preventDefault(); onSelect(u); }}
                            className={`w-full flex items-center gap-3 px-4 py-2 transition-colors ${i === focusedIndex ? 'bg-gray-50' : 'hover:bg-gray-50'}`}
                        >
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-gray-200 to-gray-300 flex-shrink-0 overflow-hidden text-[10px] text-white flex items-center justify-center font-bold">
                                {u.avatar_url ? <img src={u.avatar_url} className="w-full h-full object-cover" /> : (u.nickname || u.full_name || 'U')[0].toUpperCase()}
                            </div>
                            <div className="flex flex-col flex-1 min-w-0 text-left">
                                <span className="text-[13px] font-bold text-gray-700 truncate">
                                    {u.nickname ? `@${u.nickname}` : (u.full_name || 'Usuario')}
                                </span>
                                {u.nickname && u.full_name && (
                                    <span className="text-[11px] text-gray-400 truncate">{u.full_name}</span>
                                )}
                            </div>
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
