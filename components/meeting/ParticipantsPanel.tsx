'use client';

import React, { useMemo, useState } from 'react';
import {
    X, Search, MoreVertical, Mic, MicOff,
    Shield, Hand, UserX, VolumeX
} from 'lucide-react';

interface Participant {
    id: string;
    /** UUID de perfil si la identidad LiveKit es viewer-{uuid} o uuid */
    userId?: string | null;
    name: string;
    avatar?: string;
    isHost: boolean;
    isMe: boolean;
    isMicOn: boolean;
    isCamOn: boolean;
    isHandRaised: boolean;
    /** Solicitud registrada en live_access (requested) — el host debe verlo aunque falle metadata LiveKit */
    isVoicePending?: boolean;
    badge?: { label: string; emoji?: string } | null;
}

interface ParticipantsPanelProps {
    participants: Participant[];
    onClose: () => void;
    isHost: boolean;
    onMuteParticipant: (id: string) => void;
    onRemoveParticipant: (id: string) => void;
    onPromoteParticipant?: (id: string, canPublish: boolean) => void;
    voiceRequests?: any[];
    onApproveVoice?: (userId: string) => void;
    /** Host rechaza la solicitud de mic (sin aprobar) */
    onDenyVoice?: (userId: string) => void;
}

function ParticipantMenu({
    participantId,
    participantName,
    onPromoteParticipant,
    onMuteParticipant,
    onRemoveParticipant,
}: {
    participantId: string;
    participantName: string;
    onPromoteParticipant?: (id: string, canPublish: boolean) => void;
    onMuteParticipant: (id: string) => void;
    onRemoveParticipant: (id: string) => void;
}) {
    const [open, setOpen] = useState(false);
    return (
        <div className="relative">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                className="p-1 hover:bg-white/10 rounded-full text-gray-400 transition-opacity"
                aria-expanded={open}
                aria-haspopup="true"
                aria-label={`Opciones de ${participantName}`}
            >
                <MoreVertical className="w-4 h-4" />
            </button>
            {open && (
                <>
                    <div className="fixed inset-0 z-40" aria-hidden onClick={() => setOpen(false)} />
                    <div className="absolute right-0 top-full mt-1 w-48 bg-[#3c4043] rounded-lg shadow-2xl py-1 z-50 border border-white/10">
                        {onPromoteParticipant && (
                            <>
                                <button
                                    type="button"
                                    onClick={() => { onPromoteParticipant(participantId, true); setOpen(false); }}
                                    className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/5 text-sm text-green-400 transition-colors text-left"
                                >
                                    <Mic className="w-4 h-4" />
                                    Permitir micrófono
                                </button>
                                <button
                                    type="button"
                                    onClick={() => { onPromoteParticipant(participantId, false); setOpen(false); }}
                                    className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/5 text-sm text-amber-400 transition-colors text-left"
                                >
                                    <MicOff className="w-4 h-4" />
                                    Quitar micrófono
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={() => { onMuteParticipant(participantId); setOpen(false); }}
                            className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/5 text-sm transition-colors text-left"
                        >
                            <VolumeX className="w-4 h-4" />
                            Silenciar
                        </button>
                        <button
                            type="button"
                            onClick={() => { onRemoveParticipant(participantId); setOpen(false); }}
                            className="w-full flex items-center gap-3 px-4 py-2 hover:bg-white/5 text-sm text-red-400 transition-colors text-left"
                        >
                            <UserX className="w-4 h-4" />
                            Quitar de la reunión
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}

export function ParticipantsPanel({
    participants,
    onClose,
    isHost,
    onMuteParticipant,
    onRemoveParticipant,
    onPromoteParticipant,
    voiceRequests = [],
    onApproveVoice,
    onDenyVoice,
}: ParticipantsPanelProps) {
    const [search, setSearch] = useState('');
    const q = search.trim().toLowerCase();

    const filteredParticipants = useMemo(() => {
        const list = !q ? [...participants] : participants.filter((p) => p.name.toLowerCase().includes(q));
        list.sort((a, b) => {
            if (a.isHost !== b.isHost) return a.isHost ? -1 : 1;
            const ap = a.isVoicePending || a.isHandRaised ? 1 : 0;
            const bp = b.isVoicePending || b.isHandRaised ? 1 : 0;
            if (ap !== bp) return bp - ap;
            return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });
        });
        return list;
    }, [participants, q]);

    /** Solicitudes en BD de usuarios que aún no aparecen en LiveKit (p. ej. conectando) */
    const orphanVoiceRequests = useMemo(() => {
        const uuids = new Set(participants.map((p) => p.userId).filter(Boolean) as string[]);
        return voiceRequests.filter((r: { user_id?: string }) => r.user_id && !uuids.has(r.user_id));
    }, [voiceRequests, participants]);

    return (
        <div className="flex flex-col h-full bg-[#202124] text-white overflow-hidden min-h-0">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10 flex-shrink-0">
                <h2 className="text-lg font-medium">Personas</h2>
                <button type="button" onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors" aria-label="Cerrar panel">
                    <X className="w-5 h-5" />
                </button>
            </div>

            <div className="p-4 space-y-3 flex-shrink-0 border-b border-white/5">
                <p className="text-[10px] text-gray-500 leading-relaxed">
                    Para invitar, comparte el enlace del live desde el botón <strong className="text-gray-400">Compartir</strong> en la barra superior.
                </p>

                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" aria-hidden />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre…"
                        className="w-full bg-[#3c4043] border border-transparent rounded-lg py-2 pl-10 pr-4 text-sm focus:ring-0 focus:border-white/20 placeholder-gray-500"
                        aria-label="Buscar participantes"
                    />
                </div>
            </div>

            {/* Solicitudes huérfanas: en sala aún no listada en LiveKit */}
            {isHost && orphanVoiceRequests.length > 0 && (
                <div className="px-4 pb-2 border-b border-white/10">
                    <div className="text-[11px] uppercase tracking-wider text-amber-400 font-bold mb-3 flex items-center gap-2">
                        <Hand className="w-3 h-3 shrink-0 animate-pulse" /> Piden la palabra (conectando… {orphanVoiceRequests.length})
                    </div>
                    <div className="space-y-3">
                        {orphanVoiceRequests.map((req: { user_id: string; profiles?: { nickname?: string; full_name?: string; avatar_url?: string } }) => (
                            <div key={req.user_id} className="flex items-center justify-between bg-amber-500/15 p-2 rounded-xl border border-amber-500/35">
                                <div className="flex items-center gap-2 min-w-0">
                                    <div className="w-7 h-7 rounded-full bg-amber-600 flex items-center justify-center text-[10px] font-bold overflow-hidden shrink-0">
                                        {req.profiles?.avatar_url ? (
                                            <img src={req.profiles.avatar_url} alt="" className="w-full h-full object-cover" />
                                        ) : (
                                            (req.profiles?.nickname || 'U').charAt(0)
                                        )}
                                    </div>
                                    <span className="text-xs font-medium truncate max-w-[140px] sm:max-w-[160px]">
                                        {req.profiles?.full_name || req.profiles?.nickname || 'Usuario'}
                                    </span>
                                </div>
                                <div className="flex gap-1 flex-shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => onApproveVoice?.(req.user_id)}
                                        className="min-h-[36px] px-2.5 py-1 bg-green-600 hover:bg-green-700 text-white text-[10px] font-bold rounded-lg transition-colors"
                                    >
                                        Autorizar mic
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onDenyVoice?.(req.user_id)}
                                        className="min-h-[36px] px-2.5 py-1 bg-white/10 hover:bg-white/15 text-gray-300 text-[10px] font-bold rounded-lg transition-colors border border-white/10"
                                    >
                                        Rechazar
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* List */}
            <div className="flex-1 overflow-y-auto px-4 pb-4">
                <div className="text-[11px] uppercase tracking-wider text-gray-500 font-bold mb-3">
                    En la llamada
                </div>

                <div className="space-y-1">
                    {filteredParticipants.length === 0 && q ? (
                        <p className="text-xs text-gray-500 py-4 text-center">Nadie coincide con «{search.trim()}»</p>
                    ) : null}
                    {filteredParticipants.map((p) => (
                        <div
                            key={p.id}
                            className={`flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 py-2.5 px-1 -mx-1 rounded-xl group ${
                                p.isVoicePending || p.isHandRaised ? 'bg-amber-500/10 ring-1 ring-amber-500/40' : ''
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="relative shrink-0">
                                    {p.avatar ? (
                                        <img src={p.avatar} alt={p.name} className="w-8 h-8 rounded-full object-cover" />
                                    ) : (
                                        <div className="w-8 h-8 rounded-full bg-indigo-600 flex items-center justify-center text-xs font-bold uppercase">
                                            {p.name.charAt(0)}
                                        </div>
                                    )}
                                    {!p.isHost && (p.isHandRaised || p.isVoicePending) && (
                                        <div
                                            className="absolute -left-1 -top-1 z-[1] flex h-5 w-5 items-center justify-center rounded-full bg-yellow-400 text-gray-900 shadow-md ring-2 ring-yellow-200/90"
                                            title={p.isVoicePending ? 'Pide la palabra (pendiente de autorizar)' : 'Mano levantada'}
                                            aria-hidden
                                        >
                                            <Hand className="h-3 w-3 shrink-0" strokeWidth={2.5} />
                                        </div>
                                    )}
                                    {p.isHost && (
                                        <div className="absolute -bottom-1 -right-1 bg-white rounded-full p-0.5" title="Organizador">
                                            <Shield className="w-2.5 h-2.5 text-blue-600 fill-blue-600" />
                                        </div>
                                    )}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-sm font-medium flex flex-wrap items-center gap-1.5">
                                        <span className="truncate">{p.name}</span>
                                        {p.isMe && <span className="text-xs text-gray-400 font-normal shrink-0">(tú)</span>}
                                        {p.badge?.label && (
                                            <span className="inline-flex items-center gap-1 text-[10px] font-black px-2 py-0.5 rounded-full bg-yellow-500/15 text-yellow-400 border border-yellow-500/20 shrink-0">
                                                <span className="text-[11px]">{p.badge.emoji || '🏆'}</span>
                                                {p.badge.label}
                                            </span>
                                        )}
                                    </div>
                                    {p.isHost && <div className="text-[10px] text-gray-500 uppercase font-black tracking-tight">Organizador de la reunión</div>}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-end gap-1.5 sm:pl-2">
                                {(p.isHandRaised || p.isVoicePending) && (
                                    <div
                                        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                                            p.isVoicePending
                                                ? 'bg-amber-500/25 text-amber-100 border-amber-400/50 shadow-[0_0_12px_rgba(245,158,11,0.25)]'
                                                : 'bg-yellow-500/25 text-yellow-300 border-yellow-400/60 shadow-[0_0_10px_rgba(250,204,21,0.35)] animate-pulse'
                                        }`}
                                    >
                                        <Hand className="w-3.5 h-3.5 shrink-0 text-yellow-300" />
                                        {p.isVoicePending ? 'Esperando autorización' : 'Mano levantada'}
                                    </div>
                                )}

                                {isHost && !p.isMe && p.isVoicePending && p.userId && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => onApproveVoice?.(p.userId!)}
                                            className="min-h-[36px] px-2.5 py-1 bg-green-600 hover:bg-green-500 text-white text-[10px] font-bold rounded-lg transition-colors shrink-0"
                                        >
                                            Autorizar mic
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onDenyVoice?.(p.userId!)}
                                            className="min-h-[36px] px-2 py-1 bg-white/10 hover:bg-white/15 text-gray-300 text-[10px] font-bold rounded-lg border border-white/15 shrink-0"
                                        >
                                            Rechazar
                                        </button>
                                    </>
                                )}

                                <div className="flex items-center shrink-0">
                                    {p.isMicOn ? (
                                        <Mic className="w-4 h-4 text-gray-400" />
                                    ) : (
                                        <MicOff className="w-4 h-4 text-red-500" />
                                    )}
                                </div>

                                {(isHost && !p.isMe) && (
                                    <ParticipantMenu
                                        participantId={p.id}
                                        participantName={p.name}
                                        onPromoteParticipant={onPromoteParticipant}
                                        onMuteParticipant={onMuteParticipant}
                                        onRemoveParticipant={onRemoveParticipant}
                                    />
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

        </div>
    );
}
