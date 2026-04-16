'use client';

import React, { useState } from 'react';
import {
    X, MessageSquare, BarChart2, Plus, Send,
    ThumbsUp, Pin, CheckCircle2, Trash2
} from 'lucide-react';

interface Question {
    id: string;
    userName: string;
    avatar?: string;
    text: string;
    upvotes: number;
    isAnswered: boolean;
    isPinned: boolean;
    /** Texto de la respuesta del host (live_qa_items.answer) */
    answer?: string | null;
}

interface Poll {
    id: string;
    question: string;
    options: { text: string; votes: number }[];
    isActive: boolean;
    userVotedIndex?: number;
}

interface QAPollPanelProps {
    questions: Question[];
    polls: Poll[];
    onClose: () => void;
    isHost: boolean;
    onAskQuestion: (text: string) => void;
    onUpvoteQuestion: (id: string) => void;
    onCreatePoll: (question: string, options: string[]) => void;
    onVotePoll: (pollId: string, optionIndex: number) => void;
    // Host only actions
    onPinQuestion?: (id: string) => void;
    onAnswerQuestion?: (id: string) => void;
    onDeleteQuestion?: (id: string) => void;
    onEndPoll?: (id: string) => void;
}

export function QAPollPanel({
    questions,
    polls,
    onClose,
    isHost,
    onAskQuestion,
    onUpvoteQuestion,
    onCreatePoll,
    onVotePoll,
    onPinQuestion,
    onAnswerQuestion,
    onDeleteQuestion,
    onEndPoll
}: QAPollPanelProps) {
    const [tab, setTab] = useState<'qa' | 'polls'>('qa');
    const [newQuestion, setNewQuestion] = useState('');
    const [showCreatePoll, setShowCreatePoll] = useState(false);

    // Create Poll State
    const [pollQuestion, setPollQuestion] = useState('');
    const [pollOptions, setPollOptions] = useState(['', '']);

    const handleCreatePoll = () => {
        if (!pollQuestion.trim() || pollOptions.some(o => !o.trim())) return;
        onCreatePoll(pollQuestion, pollOptions);
        setPollQuestion('');
        setPollOptions(['', '']);
        setShowCreatePoll(false);
    };

    const addOption = () => setPollOptions([...pollOptions, '']);

    return (
        <div className="flex flex-col h-full bg-[#202124] text-white overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between p-4 border-b border-white/10">
                <h2 className="text-lg font-medium">Actividades</h2>
                <button onClick={onClose} className="p-2 hover:bg-white/5 rounded-full transition-colors">
                    <X className="w-5 h-5" />
                </button>
            </div>

            {/* Tabs */}
            <div className="flex border-b border-white/10">
                <button
                    onClick={() => setTab('qa')}
                    className={`flex-1 py-3 text-sm font-medium transition-colors border-b-2 ${tab === 'qa' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400 hover:text-white'
                        }`}
                >
                    <div className="flex items-center justify-center gap-2">
                        <MessageSquare className="w-4 h-4" />
                        Preguntas
                    </div>
                </button>
                <button
                    onClick={() => setTab('polls')}
                    className={`flex-1 py-3 text-sm font-medium transition-colors border-b-2 ${tab === 'polls' ? 'border-blue-500 text-blue-400' : 'border-transparent text-gray-400 hover:text-white'
                        }`}
                >
                    <div className="flex items-center justify-center gap-2">
                        <BarChart2 className="w-4 h-4" />
                        Encuestas
                    </div>
                </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {tab === 'qa' ? (
                    <>
                        {/* Ask Question Input */}
                        {!isHost && (
                            <div className="bg-[#3c4043] rounded-xl p-3 border border-white/5">
                                <textarea
                                    value={newQuestion}
                                    onChange={(e) => setNewQuestion(e.target.value)}
                                    placeholder="Escribe una pregunta..."
                                    className="w-full bg-transparent border-none focus:ring-0 text-sm resize-none placeholder-gray-500"
                                    rows={2}
                                />
                                <div className="flex justify-between items-center mt-2 pt-2 border-t border-white/10">
                                    <div className="text-[10px] text-gray-500">Tu pregunta será visible para todos</div>
                                    <button
                                        onClick={() => { onAskQuestion(newQuestion); setNewQuestion(''); }}
                                        disabled={!newQuestion.trim()}
                                        className="p-1.5 bg-blue-600 disabled:opacity-50 hover:bg-blue-700 rounded-lg transition-colors"
                                    >
                                        <Send className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Questions List */}
                        <div className="space-y-4">
                            {questions.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <MessageSquare className="w-12 h-12 text-white/5 mb-4" />
                                    <p className="text-sm text-gray-500">Nadie ha hecho preguntas todavía.</p>
                                </div>
                            ) : (
                                questions.map((q) => (
                                    <div key={q.id} className={`bg-[#292a2d] rounded-xl p-4 border transition-all ${q.isPinned ? 'border-blue-500/50 shadow-lg shadow-blue-500/10' : 'border-white/5'}`}>
                                        <div className="flex items-start justify-between mb-2">
                                            <div className="flex items-center gap-2">
                                                {q.avatar ? (
                                                    <img src={q.avatar} alt={q.userName} className="w-6 h-6 rounded-full" />
                                                ) : (
                                                    <div className="w-6 h-6 rounded-full bg-gray-600 flex items-center justify-center text-[10px] uppercase font-bold">
                                                        {q.userName.charAt(0)}
                                                    </div>
                                                )}
                                                <span className="text-xs font-medium text-gray-300">{q.userName}</span>
                                            </div>
                                            {q.isPinned && <Pin className="w-4 h-4 text-blue-400 rotate-45" />}
                                        </div>

                                        <p className="text-sm text-white mb-2">{q.text}</p>

                                        {q.answer?.trim() ? (
                                            <div className="mb-3 rounded-lg border border-green-500/25 bg-green-500/10 p-2.5">
                                                <span className="text-[10px] font-bold text-green-400">
                                                    Respuesta del Host:
                                                </span>
                                                <p className="mt-1 text-sm text-white">{q.answer.trim()}</p>
                                            </div>
                                        ) : null}

                                        <div className="flex items-center justify-between mt-4 pt-3 border-t border-white/5">
                                            <div className="flex items-center gap-4">
                                                <button
                                                    onClick={() => onUpvoteQuestion(q.id)}
                                                    className="flex items-center gap-1.5 text-xs text-gray-400 hover:text-white transition-colors"
                                                >
                                                    <ThumbsUp className={`w-3.5 h-3.5 ${q.upvotes > 0 ? 'text-blue-400' : ''}`} />
                                                    {q.upvotes}
                                                </button>
                                                {q.isAnswered && (
                                                    <div className="flex items-center gap-1.5 text-[10px] text-green-400 font-bold uppercase tracking-wider">
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                        Respondida
                                                    </div>
                                                )}
                                            </div>

                                            {isHost && (
                                                <div className="flex items-center gap-2">
                                                    <button onClick={() => onPinQuestion?.(q.id)} className="p-1.5 hover:bg-white/5 rounded-lg text-gray-400 transition-colors">
                                                        <Pin className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => onAnswerQuestion?.(q.id)} className="p-1.5 hover:bg-white/5 rounded-lg text-gray-400 transition-colors">
                                                        <CheckCircle2 className="w-4 h-4" />
                                                    </button>
                                                    <button onClick={() => onDeleteQuestion?.(q.id)} className="p-1.5 hover:bg-white/5 rounded-lg text-red-400/60 hover:text-red-400 transition-colors">
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        {/* Create Poll Button (Host Only) */}
                        {isHost && !showCreatePoll && (
                            <button
                                onClick={() => setShowCreatePoll(true)}
                                className="w-full py-2.5 bg-blue-600/10 text-blue-400 hover:bg-blue-600/20 rounded-xl text-sm font-medium border border-blue-500/20 transition-all flex items-center justify-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                Crear una encuesta
                            </button>
                        )}

                        {/* Create Poll Form */}
                        {isHost && showCreatePoll && (
                            <div className="bg-[#292a2d] rounded-xl p-4 border border-blue-500/30 animate-in fade-in slide-in-from-top-4 duration-300">
                                <input
                                    type="text"
                                    value={pollQuestion}
                                    onChange={(e) => setPollQuestion(e.target.value)}
                                    placeholder="Haz una pregunta"
                                    className="w-full bg-transparent border-none focus:ring-0 text-sm font-medium mb-4 p-0 placeholder-gray-600"
                                />
                                <div className="space-y-3">
                                    {pollOptions.map((opt, idx) => (
                                        <input
                                            key={idx}
                                            type="text"
                                            value={opt}
                                            onChange={(e) => {
                                                const newOpts = [...pollOptions];
                                                newOpts[idx] = e.target.value;
                                                setPollOptions(newOpts);
                                            }}
                                            placeholder={`Opción ${idx + 1}`}
                                            className="w-full bg-[#3c4043] border-transparent rounded-lg py-2 px-3 text-sm focus:ring-0 placeholder-gray-500"
                                        />
                                    ))}
                                    {pollOptions.length < 5 && (
                                        <button onClick={addOption} className="text-xs text-blue-400 hover:text-blue-300 flex items-center gap-1.5">
                                            <Plus className="w-3 h-3" />
                                            Añadir opción
                                        </button>
                                    )}
                                </div>
                                <div className="flex gap-2 mt-6">
                                    <button
                                        onClick={() => setShowCreatePoll(false)}
                                        className="flex-1 py-2 rounded-lg text-sm font-medium hover:bg-white/5 text-gray-400 transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        onClick={handleCreatePoll}
                                        disabled={!pollQuestion.trim() || pollOptions.some(o => !o.trim())}
                                        className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg text-sm font-medium text-white transition-colors"
                                    >
                                        Lanzar
                                    </button>
                                </div>
                            </div>
                        )}

                        {/* Polls List */}
                        <div className="space-y-4">
                            {polls.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-12 text-center">
                                    <BarChart2 className="w-12 h-12 text-white/5 mb-4" />
                                    <p className="text-sm text-gray-500">Aún no se han creado encuestas.</p>
                                </div>
                            ) : (
                                polls.map((poll) => {
                                    const totalVotes = poll.options.reduce((sum, opt) => sum + opt.votes, 0);
                                    return (
                                        <div key={poll.id} className={`bg-[#292a2d] rounded-xl p-4 border ${poll.isActive ? 'border-white/5' : 'border-white/5 opacity-60'}`}>
                                            <div className="flex items-center justify-between mb-3 text-[10px] font-bold uppercase tracking-widest">
                                                <span className={poll.isActive ? 'text-blue-400' : 'text-gray-500'}>
                                                    {poll.isActive ? 'Activa' : 'Finalizada'}
                                                </span>
                                                <span className="text-gray-500">{totalVotes} votos</span>
                                            </div>

                                            <h3 className="text-sm font-medium text-white mb-4">{poll.question}</h3>

                                            <div className="space-y-2">
                                                {poll.options.map((opt, idx) => {
                                                    const percent = totalVotes > 0 ? Math.round((opt.votes / totalVotes) * 100) : 0;
                                                    const hasVoted = poll.userVotedIndex === idx;

                                                    return (
                                                        <button
                                                            key={idx}
                                                            onClick={() => { if (poll.isActive && poll.userVotedIndex === undefined) onVotePoll(poll.id, idx); }}
                                                            disabled={!poll.isActive || poll.userVotedIndex !== undefined}
                                                            className="w-full relative group h-10 rounded-lg overflow-hidden border border-white/5"
                                                        >
                                                            {/* Background Bar */}
                                                            <div
                                                                className={`absolute inset-y-0 left-0 transition-all duration-1000 ${hasVoted ? 'bg-blue-600/30' : 'bg-white/5'}`}
                                                                style={{ width: `${percent}%` }}
                                                            />

                                                            {/* Content */}
                                                            <div className="absolute inset-0 px-3 flex items-center justify-between text-sm">
                                                                <div className="flex items-center gap-2 truncate pr-12">
                                                                    <span>{opt.text}</span>
                                                                    {hasVoted && <CheckCircle2 className="w-3.5 h-3.5 text-blue-400 shrink-0" />}
                                                                </div>
                                                                <span className={`font-mono text-xs ${hasVoted ? 'text-blue-400' : 'text-gray-500'}`}>{percent}%</span>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                            </div>

                                            {isHost && poll.isActive && (
                                                <button
                                                    onClick={() => onEndPoll?.(poll.id)}
                                                    className="w-full mt-4 py-2 border border-red-500/20 hover:bg-red-500/5 text-red-500/70 hover:text-red-500 rounded-lg text-xs font-medium transition-all"
                                                >
                                                    Finalizar encuesta
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
