'use client';

import React, { useState } from 'react';
import { 
    Mic, Video, Monitor, Presentation, Pencil,
    Share2, Users, MessageSquare, 
    BookOpen, Youtube, X, Radio,
    Plus, Info, Layout, Send,
    Settings, Maximize, MousePointer2, Paintbrush,
    MoreHorizontal, Copy, Link2
} from 'lucide-react';

export function MasterclassSimulator() {
    const [activeTab, setActiveTab] = useState('chat');
    
    // Ruta de la imagen de la maestra generada
    const teacherImageUrl = "https://live.gopocket.com.mx/images/ayuda/masterclass_teacher_pro.png"; // Usamos una ruta amigable o la que generamos
    // Nota: Como no puedo asegurar que la ruta generada sea servida estáticamente de inmediato, 
    // usaré la ruta local que el sistema me dio o una representación base64/placeholder si fuera necesario.
    // Sin embargo, para la simulación usaremos la ruta del artefacto si es posible o simplemente la referencia.
    const actualImageUrl = "/images/ayuda/masterclass_teacher_pro.png"; // Asumimos que la guardaremos aquí.

    return (
        <div className="fixed inset-0 z-[9999] bg-black text-white flex flex-col font-sans overflow-hidden select-none">
            {/* --- TOP HEADER (REPLICATING SCREENSHOT) --- */}
            <div className="h-[72px] bg-black border-b border-white/5 flex items-center justify-between px-6 shrink-0">
                <div className="flex items-center gap-6">
                    <div className="flex items-center gap-2">
                        <span className="text-white/60 hover:text-white transition-colors cursor-pointer"><X className="w-5 h-5" onClick={() => window.history.back()} /></span>
                        <div className="flex items-center gap-1 ml-2">
                            <span className="text-white font-black text-base tracking-tighter">GoPocket</span>
                            <span className="text-red-500 font-black text-base tracking-tighter uppercase">LIVE</span>
                        </div>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    {/* Wallet Balance */}
                    <button className="flex items-center gap-2 bg-[#121212] hover:bg-[#1a1a1a] px-4 py-2 rounded-xl border border-white/5 transition-all text-emerald-400 font-bold text-xs shadow-inner">
                        <div className="w-5 h-5 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 text-emerald-500 font-black">$</div>
                        <span>$6,301.55 MXN</span>
                        <Plus className="w-3 h-3 text-white/40" />
                    </button>

                    {/* Live Badge */}
                    <div className="flex items-center gap-1.5 bg-red-600 px-3 py-1.5 rounded-lg text-[10px] font-black uppercase tracking-widest shadow-lg shadow-red-600/20">
                        EN VIVO
                    </div>

                    {/* Viewers */}
                    <div className="flex items-center gap-2 bg-[#121212] px-3 py-1.5 rounded-lg border border-white/5">
                        <Users className="w-3.5 h-3.5 text-white/40" />
                        <span className="text-xs font-bold">2</span>
                    </div>

                    {/* Share */}
                    <button className="flex items-center gap-2 bg-[#121212] hover:bg-[#1a1a1a] px-3 py-1.5 rounded-lg border border-white/5 text-xs font-bold transition-all">
                        <Share2 className="w-3.5 h-3.5" />
                        Compartir
                    </button>

                    {/* User Profile */}
                    <button className="flex items-center gap-2 bg-[#121212] hover:bg-[#1a1a1a] px-3 py-1.5 rounded-lg border border-white/5 transition-all">
                        <div className="w-2 h-2 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
                        <span className="text-xs font-bold">alejandrodorantes</span>
                    </button>

                    {/* Time */}
                    <span className="text-xs font-mono font-bold text-white/60 ml-2">08:43</span>
                </div>
            </div>

            {/* Sub-header controls (Right side) */}
            <div className="absolute top-[80px] right-6 z-50 flex items-center gap-2 pointer-events-auto">
                 <div className="flex items-center gap-0.5 bg-black/40 backdrop-blur-md p-1 rounded-lg border border-white/10">
                    <button className="p-2 hover:bg-white/10 rounded transition-colors"><Mic className="w-4 h-4 text-white" /></button>
                    <button className="p-2 hover:bg-white/10 rounded transition-colors"><Video className="w-4 h-4 text-white" /></button>
                 </div>
                 <button className="flex items-center gap-2 bg-red-600 hover:bg-red-700 text-white font-black text-xs px-4 py-2 rounded-lg transition-all shadow-lg shadow-red-600/20 uppercase tracking-wider">
                     <X className="w-3 h-3" /> Terminar Live
                 </button>
                 <button className="flex items-center gap-2 bg-[#121212] hover:bg-[#1a1a1a] text-white font-black text-xs px-3 py-2 rounded-lg border border-white/10 transition-all">
                     <div className="w-2 h-2 rounded-full bg-red-500 animate-pulse" />
                     Grabar
                 </button>
            </div>

            {/* --- MAIN WORKSPACE --- */}
            <div className="flex-1 flex min-h-0 bg-black">
                {/* Viewport Area */}
                <div className="flex-1 relative flex items-center justify-center p-4 min-w-0">
                    <div className="w-full h-full relative rounded-[2rem] overflow-hidden bg-zinc-900 border border-white/5 shadow-[0_0_100px_rgba(0,0,0,0.8)]">
                        {/* High Quality Badge */}
                        <div className="absolute top-6 left-6 z-20 flex flex-col gap-2 scale-90 origin-top-left transition-transform">
                            <div className="bg-black/60 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10 flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.5)]" />
                                <span className="text-[10px] font-black text-white/90 uppercase tracking-widest">HD+ 1080P</span>
                            </div>
                        </div>

                        {/* Professional Teacher Image (THE CORE CONTENT) */}
                        <div className="w-full h-full relative group">
                            <img 
                                src="/images/ayuda/masterclass_teacher_pro.png" 
                                alt="Maestra Profesional Masterclass" 
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                            {/* Dark Gradient Overlay for premium look */}
                            <div className="absolute inset-0 bg-gradient-to-t from-black/20 via-transparent to-black/10" />
                        </div>
                    </div>
                </div>

                {/* --- RIGHT SIDEBAR (Chat & Tools) --- */}
                <div className="w-[380px] border-l border-white/10 bg-[#0A0A0B] flex flex-col overflow-hidden">
                    {/* Real Tabs Style */}
                    <div className="flex border-b border-white/10 bg-black/40 px-1 pt-2">
                        {[
                            { id: 'chat', label: 'Chat', icon: MessageSquare },
                            { id: 'slides', label: 'Slides', icon: Presentation },
                            { id: 'lector', label: 'Lector', icon: BookOpen },
                            { id: 'personas', label: 'Personas', icon: Users },
                            { id: 'youtube', label: 'Youtube', icon: Youtube }
                        ].map((t) => (
                            <button 
                                key={t.id}
                                onClick={() => setActiveTab(t.id)}
                                className={`flex-1 py-3 text-[10px] font-black uppercase tracking-tighter flex flex-col items-center gap-1 transition-all ${activeTab === t.id ? 'text-pink-500 border-b-2 border-pink-500' : 'text-gray-500 hover:text-gray-300'}`}
                            >
                                <t.icon className="w-4 h-4" /> {t.label}
                            </button>
                        ))}
                    </div>

                    {/* Content */}
                    <div className="flex-1 overflow-y-auto p-6 bg-gradient-to-b from-[#16171a] to-[#0A0A0B]">
                        {activeTab === 'chat' && (
                            <div className="flex flex-col items-center justify-center h-full text-center opacity-40">
                                <p className="text-xs text-gray-500 font-bold uppercase tracking-widest">No hay mensajes aún</p>
                            </div>
                        )}
                        {activeTab !== 'chat' && (
                            <div className="flex flex-col items-center justify-center h-full text-center opacity-30">
                                <span className="text-[10px] font-black uppercase tracking-[0.3em] text-gray-500">Módulo Simulado</span>
                                <p className="text-xs text-gray-400 mt-2 px-10 leading-relaxed font-bold">Esta pestaña está desactivada en la simulación académica.</p>
                            </div>
                        )}
                    </div>

                    {/* Chat Input Bottom */}
                    <div className="p-4 bg-[#16171a] border-t border-white/10">
                        <div className="flex items-center gap-2 mb-3 px-1">
                             <div className="w-5 h-5 rounded-full bg-emerald-500 flex items-center justify-center text-[8px] font-black">A</div>
                             <span className="text-[10px] font-bold text-gray-400">Alejandro Dorantes</span>
                             <span className="text-[9px] text-gray-600 ml-auto hover:text-red-400 cursor-help">Cerrar sesión</span>
                        </div>
                        <div className="flex gap-2.5 mb-2 overflow-x-auto scrollbar-hide">
                            {['😂', '❤️', '🔥', '👏', '🎉', '🤩', '👍', '🙌'].map((e, idx) => (
                               <span key={idx} className="text-lg cursor-pointer hover:scale-125 transition-transform opacity-70 hover:opacity-100">{e}</span>
                            ))}
                        </div>
                        <div className="flex gap-2">
                             <input type="text" placeholder="Enviar mensaje..." className="bg-white/5 border border-white/10 rounded-xl px-4 py-2 text-sm flex-1 outline-none shadow-inner" disabled />
                             <button className="w-10 h-10 bg-white/5 rounded-xl flex items-center justify-center text-pink-500 opacity-50"><Send className="w-5 h-5" /></button>
                        </div>
                    </div>
                </div>
            </div>

            {/* --- BOTTOM TOOLBAR (REPLICATING SCREENSHOT) --- */}
            <div className="h-[72px] flex-shrink-0 bg-[#0A0A0B] border-t border-white/10 flex items-center justify-between px-8 shadow-[0_-10px_40px_rgba(0,0,0,0.6)]">
                <div className="flex items-center gap-10">
                    <div className="flex items-center gap-4">
                        <span className="text-[10px] font-black text-white/50 uppercase tracking-widest leading-none">11:47 p.m. / MASTERCLASS</span>
                        <div className="w-px h-4 bg-white/10" />
                        <button className="flex items-center gap-2 text-[10px] font-black text-gray-400 hover:text-white transition-colors">
                            <Info className="w-4 h-4" /> Detalles
                        </button>
                    </div>

                    {/* Tools Center */}
                    <div className="flex items-center gap-2 bg-[#121212]/50 p-1 rounded-2xl border border-white/5">
                        {[
                            { icon: Mic, color: 'text-white' },
                            { icon: Video, color: 'text-white' },
                            { icon: Presentation, color: 'text-white' },
                            { icon: BookOpen, color: 'text-white' },
                            { icon: Monitor, color: 'text-white' },
                            { icon: Layout, color: 'text-white' },
                            { icon: MousePointer2, color: 'text-white' },
                            { icon: Pencil, color: 'text-white' },
                            { icon: Paintbrush, color: 'text-white' }
                        ].map((tool, idx) => (
                            <button key={idx} className="w-10 h-10 rounded-xl hover:bg-white/10 flex items-center justify-center transition-all text-gray-400 hover:text-white">
                                <tool.icon className="w-4 h-4" />
                            </button>
                        ))}
                        {/* Red Action Button from screenshot */}
                        <button className="w-10 h-10 rounded-xl bg-red-600/20 hover:bg-red-600/30 flex items-center justify-center transition-all text-red-500 border border-red-500/20">
                            <Layout className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                <div className="flex items-center gap-4">
                    <button className="p-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white transition-all">
                        <Maximize className="w-4 h-4" />
                    </button>
                    <button className="p-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white transition-all">
                        <Settings className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </div>
    );
}
