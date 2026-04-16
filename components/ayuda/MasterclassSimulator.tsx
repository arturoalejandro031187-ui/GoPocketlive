'use client';

import React from 'react';
import Link from 'next/link';
import { 
    Mic, Video, Monitor, Presentation, Pencil, FileText, 
    MoreHorizontal, Share2, Users, MessageSquare, 
    Layers, BookOpen, Youtube, X, Radio, Clock, 
    Circle, Plus, Info, Layout, ArrowLeft
} from 'lucide-react';

export function MasterclassSimulator() {
  const [activeTab, setActiveTab] = React.useState('chat');

  return (
    <div className="fixed inset-0 bg-[#0f0f0f] flex flex-col font-sans select-none z-[9999]">
      {/* Top Bar - Simplified & Clearer */}
      <div className="h-14 bg-[#1a1a1a] border-b border-white/5 flex items-center justify-between px-6 shrink-0 shadow-lg">
        <div className="flex items-center gap-6">
          <Link href="/ayuda" className="flex items-center gap-2 text-white/40 hover:text-white transition-colors group">
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span className="text-xs font-bold">Salir del Simulador</span>
          </Link>
          
          <div className="h-6 w-px bg-white/10" />

          <div className="flex items-center gap-2">
            <span className="text-[10px] text-white/30 uppercase font-black tracking-[0.2em]">ID Sesión:</span>
            <span className="text-[11px] text-white/70 font-mono font-bold">821b6fd9...8663</span>
          </div>
        </div>

        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-pink-500/10 px-4 py-1.5 rounded-full border border-pink-500/20">
            <div className="w-1.5 h-1.5 bg-pink-500 rounded-full animate-pulse" />
            <span className="text-[10px] text-pink-500 uppercase font-black tracking-widest">EN VIVO</span>
          </div>
          
          <div className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10">
            <Users className="w-3.5 h-3.5 text-white/60" />
            <span className="text-[11px] text-white font-bold">2</span>
          </div>
          
          <div className="flex items-center gap-2 text-white/80 font-bold border-l border-white/10 pl-4 ml-2">
            <div className="w-2 h-2 bg-emerald-500 rounded-full" />
            <span className="text-[11px]">Alejandro Dorantes</span>
          </div>
          
          <span className="text-[11px] text-white/40 font-mono font-bold tracking-tighter ml-2">12:37</span>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden min-h-0">
        {/* Main Content Area */}
        <div className="flex-1 flex flex-col relative bg-black overflow-hidden group/main">
          {/* Instructor Video Simulation */}
          <div className="w-full h-full relative">
            <img 
               src="/images/ayuda/masterclass_instructor.png" 
               alt="Masterclass Instructor" 
               className="w-full h-full object-cover opacity-90"
            />
            {/* Overlay Gradient - Subtler */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />
            
            {/* Wallet Info Badge - Flat & Clean */}
            <div className="absolute top-8 left-8 flex items-center gap-4 bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl p-4 shadow-2xl">
               <div className="w-10 h-10 rounded-full bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20 text-emerald-400 font-black text-xl">
                  $
               </div>
               <div className="flex flex-col">
                  <span className="text-[9px] text-white/30 font-black uppercase tracking-widest mb-1">Balance Actual</span>
                  <span className="text-lg text-white font-black tracking-tighter leading-none">$8,301.55 MXN</span>
               </div>
            </div>

            {/* Float Controls Corner */}
            <div className="absolute top-8 right-8 flex flex-col gap-3">
                <div className="bg-black/60 backdrop-blur-md border border-white/10 rounded-2xl p-2 flex flex-col gap-2 shadow-2xl">
                    <button className="w-12 h-12 rounded-xl flex items-center justify-center hover:bg-white/10 transition-all text-white/60 hover:text-white">
                        <Layout className="w-5 h-5" />
                    </button>
                    <button className="w-12 h-12 rounded-xl flex items-center justify-center hover:bg-white/10 transition-all text-white/60 hover:text-white">
                        <Video className="w-5 h-5" />
                    </button>
                </div>
            </div>

            {/* Masterclass Label (Bottom Left) */}
            <div className="absolute bottom-8 left-8">
                <div className="flex flex-col gap-1">
                    <span className="text-[10px] text-white/30 font-black uppercase tracking-[0.3em]">Sesión Educativa Pro</span>
                    <div className="px-4 py-2 text-xs font-black text-white bg-black/60 backdrop-blur-md border border-white/10 rounded-lg uppercase tracking-[0.2em] shadow-xl">
                        11:00 p.m. / MASTERCLASS
                    </div>
                </div>
            </div>
            
            {/* Record / End Control (Bottom Center) - Simplified */}
            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 flex items-center gap-4 p-2 bg-black/60 backdrop-blur-md border border-white/10 rounded-[2rem] shadow-[0_30px_60px_-12px_rgba(0,0,0,0.5)]">
                <button className="flex items-center gap-3 bg-rose-600 hover:bg-rose-700 px-8 py-4 rounded-[1.5rem] transition-all shadow-lg active:scale-95">
                    <span className="text-sm font-black text-white uppercase tracking-widest leading-none">Terminar Live</span>
                </button>
                <button className="flex items-center gap-3 bg-white/10 hover:bg-white/20 px-6 py-4 rounded-[1.5rem] border border-white/10 transition-all group">
                    <Circle className="w-4 h-4 text-rose-500 fill-rose-500 animate-pulse" />
                    <span className="text-sm font-black text-white/80 uppercase tracking-widest leading-none">Grabar Clase</span>
                </button>
            </div>
          </div>

          {/* Floating Lower Toolbars - Cleaner Grid */}
          <div className="absolute bottom-32 left-1/2 -translate-x-1/2 flex items-center gap-3 p-2 bg-black/60 backdrop-blur-md border border-white/10 rounded-[2rem] shadow-2xl">
             {[
               { icon: Mic, label: 'Audio', color: 'hover:bg-emerald-500' },
               { icon: Video, label: 'Video', color: 'hover:bg-emerald-500' },
               { icon: Presentation, label: 'Diapositivas', color: 'hover:bg-pink-500' },
               { icon: BookOpen, label: 'Lector PDF', color: 'hover:bg-pink-500' },
               { icon: Monitor, label: 'Pantalla', color: 'hover:bg-blue-500' },
               { icon: Layout, label: 'Escena Pro', color: 'hover:bg-blue-500' },
               { icon: Pencil, label: 'Punta Pro', color: 'hover:bg-orange-500' },
               { icon: Layers, label: 'Pizarra', color: 'hover:bg-purple-500' },
               { icon: Youtube, label: 'YouTube', color: 'hover:bg-red-600' }
             ].map((tool, idx) => (
                <div key={idx} className="group/tool relative">
                    <button className={`w-12 h-12 rounded-xl flex items-center justify-center transition-all bg-white/5 text-white/60 hover:text-white ${tool.color}`}>
                        <tool.icon className="w-5 h-5" />
                    </button>
                    <div className="hidden group-hover/tool:block absolute -top-12 left-1/2 -translate-x-1/2 bg-gray-900 border border-white/10 px-3 py-1.5 rounded-lg text-[10px] font-black text-white uppercase tracking-widest whitespace-nowrap shadow-2xl">
                        {tool.label}
                    </div>
                </div>
             ))}
          </div>
        </div>

        {/* Sidebar - Clean & Modular */}
        <div className="w-96 bg-[#1a1a1a] border-l border-white/5 flex flex-col shrink-0">
          {/* Sidebar Tabs */}
          <div className="flex border-b border-white/5 p-1.5 bg-black/20">
             {[
               { id: 'chat', icon: MessageSquare, label: 'Comunicación' },
               { id: 'slides', icon: Presentation, label: 'Contenido' },
               { id: 'lector', icon: BookOpen, label: 'Documentos' },
               { id: 'personas', icon: Users, label: 'Asistentes' },
               { id: 'youtube', icon: Youtube, label: 'Multimedia' }
             ].map((tab) => (
                <button 
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex flex-col items-center py-3 rounded-xl transition-all ${activeTab === tab.id ? 'bg-white/5 shadow-inner' : 'opacity-30 hover:opacity-100 hover:bg-white/5'}`}
                >
                  <tab.icon className={`w-4 h-4 mb-1.5 ${activeTab === tab.id ? 'text-pink-500' : 'text-white'}`} />
                  <span className={`text-[8px] font-black uppercase tracking-widest ${activeTab === tab.id ? 'text-white' : 'text-white/60'}`}>{tab.label.split(' ')[0]}</span>
                </button>
             ))}
          </div>

          {/* Sidebar Content */}
          <div className="flex-1 overflow-hidden flex flex-col p-6">
             {activeTab === 'chat' ? (
                <>
                  <div className="flex-1 flex flex-col justify-center items-center gap-4 text-center opacity-20">
                     <div className="w-20 h-20 rounded-full border-2 border-dashed border-white flex items-center justify-center mb-2">
                        <MessageSquare className="w-8 h-8" />
                     </div>
                     <h3 className="text-sm font-black text-white uppercase tracking-widest">Chat de Sesión</h3>
                     <p className="text-[11px] text-white leading-relaxed max-w-[180px]">Aquí es donde interactúas con tus alumnos en tiempo real.</p>
                  </div>
                  
                  {/* Fake Chat Entry Box */}
                  <div className="mt-auto pt-6 border-t border-white/5">
                     <div className="bg-[#242424] border border-white/10 rounded-2xl p-4 flex flex-col gap-4 shadow-xl">
                        <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-gradient-to-br from-pink-500 to-purple-600 flex items-center justify-center text-[10px] font-black shadow-lg">AD</div>
                            <span className="text-[11px] font-black text-white tracking-widest">Alejandro (Host)</span>
                        </div>
                        <div className="flex flex-wrap gap-2.5 opacity-60 hover:opacity-100 transition-opacity">
                            {['😂', '❤️', '🔥', '👏', '🎉', '🤩', '👍', '🙌'].map((e, idx) => (
                               <span key={idx} className="text-xl cursor-not-allowed hover:scale-125 transition-transform">{e}</span>
                            ))}
                        </div>
                        <div className="relative">
                            <input 
                               type="text" 
                               placeholder="Simular envío de mensaje..." 
                               disabled
                               className="w-full bg-black/30 border border-white/5 rounded-xl py-3 px-4 text-xs text-white/30 font-medium italic"
                            />
                        </div>
                     </div>
                  </div>
                </>
             ) : (
                <div className="flex-1 flex items-center justify-center text-center p-8">
                   <div className="space-y-4 opacity-30">
                      <div className="w-16 h-16 rounded-3xl bg-white/5 border border-white/10 flex items-center justify-center mx-auto">
                        <Info className="w-6 h-6" />
                      </div>
                      <h4 className="text-xs font-black text-white uppercase tracking-[0.2em]">Pestaña de {activeTab}</h4>
                      <p className="text-[11px] text-white leading-relaxed font-medium">Este módulo está en modo simulación. En el Studio real, aquí cargarías tus archivos y gestionarías las dinámicas de clase.</p>
                   </div>
                </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}
