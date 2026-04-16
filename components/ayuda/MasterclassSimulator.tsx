'use client';

import React from 'react';
import { 
    Mic, Video, Monitor, Presentation, Pencil, FileText, 
    MoreHorizontal, Share2, Users, MessageSquare, 
    Layers, BookOpen, Youtube, X, Radio, Clock, 
    Circle, Plus, Info, Layout
} from 'lucide-react';

export function MasterclassSimulator() {
  const [activeTab, setActiveTab] = React.useState('chat');

  return (
    <div className="w-full bg-[#0f0f0f] rounded-[2.5rem] overflow-hidden border border-white/10 shadow-[0_50px_100px_-20px_rgba(0,0,0,0.4)] aspect-video sm:aspect-auto flex flex-col font-sans select-none">
      {/* Top Bar */}
      <div className="h-14 bg-[#141414] border-b border-white/5 flex items-center justify-between px-6 shrink-0">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10 group cursor-help transition-all hover:bg-white/10">
            <span className="text-[10px] text-white/40 uppercase font-black tracking-widest">ID Sesión</span>
            <span className="text-[11px] text-white/80 font-mono font-bold tracking-tighter">821b6fd9...8663</span>
            <div className="hidden group-hover:block absolute top-12 bg-gray-900 text-white text-[10px] p-2 rounded-md z-50 shadow-xl border border-white/10 w-48 leading-relaxed">
                Identificador único de la sesión para soporte técnico y seguimiento.
            </div>
          </div>
          
          <div className="flex items-center gap-2 bg-emerald-500/10 px-3 py-1.5 rounded-lg border border-emerald-500/20">
            <span className="text-[10px] text-emerald-400 uppercase font-black tracking-widest flex items-center gap-1.5">
               <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
               UHD • 4K
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 bg-pink-500/10 px-4 py-1.5 rounded-lg border border-pink-500/20 group cursor-help relative">
            <div className="w-2 h-2 bg-pink-500 rounded-full animate-pulse" />
            <span className="text-[10px] text-pink-500 uppercase font-black tracking-widest">EN VIVO</span>
             <div className="hidden group-hover:block absolute top-10 left-1/2 -translate-x-1/2 bg-gray-900 text-white text-[10px] p-2 rounded-md z-50 shadow-xl border border-white/10 w-40 text-center leading-relaxed">
                Indica que la señal está siendo transmitida en tiempo real.
            </div>
          </div>
          
          <div className="flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10">
            <Users className="w-3.5 h-3.5 text-white/60" />
            <span className="text-[11px] text-white font-bold">2</span>
          </div>
          
          <div className="hidden md:flex items-center gap-1.5 bg-white/5 px-3 py-1.5 rounded-lg border border-white/10 cursor-pointer hover:bg-white/10 transition-all">
            <Share2 className="w-3.5 h-3.5 text-white/60" />
            <span className="text-[11px] text-white font-bold">Compartir</span>
          </div>

          <div className="h-4 w-px bg-white/10 mx-1" />

          <div className="flex items-center gap-2">
            <div className="w-2 h-2 bg-emerald-500 rounded-full" />
            <span className="text-[11px] text-white/80 font-bold">Alejandro Dorantes</span>
          </div>
          
          <span className="text-[11px] text-white/40 font-mono font-bold tracking-tighter">12:37</span>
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
               className="w-full h-full object-cover"
            />
            {/* Overlay Gradient */}
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-black/30" />
            
            {/* Wallet Info Badge */}
            <div className="absolute top-6 left-6 flex items-center gap-3 bg-black/40 backdrop-blur-xl border border-white/10 rounded-2xl px-4 py-2 group/wallet cursor-help transition-all hover:bg-black/60">
               <div className="w-8 h-8 rounded-full bg-emerald-500/20 flex items-center justify-center border border-emerald-500/30">
                  <span className="text-emerald-400 font-bold text-lg">$</span>
               </div>
               <div className="flex flex-col">
                  <span className="text-[10px] text-white/40 font-black uppercase tracking-widest leading-none">Mi Monedero</span>
                  <span className="text-sm text-white font-black">$8,301.55 MXN</span>
               </div>
               <div className="w-5 h-5 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-all">
                  <Plus className="w-3 h-3 text-white/60" />
               </div>
               
               <div className="hidden group-hover/wallet:block absolute top-14 left-0 bg-gray-900/95 text-white/90 text-[10px] p-4 rounded-2xl z-50 shadow-2xl border border-white/10 w-64 backdrop-blur-3xl leading-relaxed">
                  <p className="font-black text-[9px] uppercase tracking-widest mb-2 text-emerald-400">Balance en Tiempo Real</p>
                  Tus ingresos acumulados por entradas, regalos y donaciones durante el evento se reflejan aquí de inmediato.
               </div>
            </div>

            {/* Float Controls Corner */}
            <div className="absolute top-6 right-6 flex flex-col gap-2">
                <button className="w-10 h-10 rounded-xl bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-pink-500 transition-all group/btn">
                    <Layout className="w-4 h-4 text-white group-hover/btn:scale-110 transition-all" />
                    <div className="hidden group-hover/btn:block absolute right-12 bg-gray-900 px-3 py-1.5 rounded-lg text-white text-[10px] font-black uppercase tracking-widest whitespace-nowrap shadow-xl">Diseño</div>
                </button>
                <button className="w-10 h-10 rounded-xl bg-black/40 backdrop-blur-md border border-white/10 flex items-center justify-center hover:bg-pink-500 transition-all group/btn">
                    <Video className="w-4 h-4 text-white group-hover/btn:scale-110 transition-all" />
                    <div className="hidden group-hover/btn:block absolute right-12 bg-gray-900 px-3 py-1.5 rounded-lg text-white text-[10px] font-black uppercase tracking-widest whitespace-nowrap shadow-xl">Efectos</div>
                </button>
            </div>

            {/* Masterclass Label (Bottom Left) */}
            <div className="absolute bottom-6 left-6">
                <div className="flex items-center gap-3">
                    <div className="px-3 py-1 text-[11px] font-black text-white bg-black/40 backdrop-blur-md border border-white/10 rounded-md uppercase tracking-[0.2em]">
                        11:00 p.m. / MASTERCLASS
                    </div>
                </div>
            </div>
            
            {/* Record / End Control (Bottom Center) */}
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-3 p-1.5 bg-black/40 backdrop-blur-2xl border border-white/15 rounded-2xl shadow-2xl">
                <button className="flex items-center gap-2 bg-pink-500 hover:bg-pink-600 px-5 py-3 rounded-xl transition-all shadow-lg active:scale-95 group/end">
                    <span className="text-xs font-black text-white uppercase tracking-widest">Terminar Live</span>
                    <div className="hidden group-hover/end:block absolute -top-12 left-1/2 -translate-x-1/2 bg-rose-600 px-3 py-1.5 rounded-lg text-white text-[9px] font-black uppercase tracking-[0.2em] whitespace-nowrap">Cerrar sesión</div>
                </button>
                <button className="flex items-center gap-2 bg-white/10 hover:bg-red-500/20 px-4 py-3 rounded-xl border border-white/10 transition-all transition-colors group/rec">
                    <Circle className="w-3.5 h-3.5 text-red-500 fill-red-500 animate-pulse" />
                    <span className="text-xs font-black text-white/80 uppercase tracking-widest">Grabar</span>
                </button>
            </div>
          </div>

          {/* Floating Lower Toolbars (Icons from screenshot) */}
          <div className="absolute bottom-24 left-1/2 -translate-x-1/2 flex items-center gap-2 p-1 bg-white/5 backdrop-blur-2xl border border-white/10 rounded-2xl opacity-0 group-hover/main:opacity-100 transition-all duration-500 translate-y-4 group-hover/main:translate-y-0">
             {[
               { icon: Mic, label: 'Mic', color: 'bg-white/10 hover:bg-emerald-500' },
               { icon: Video, label: 'Cámara', color: 'bg-white/10 hover:bg-emerald-500' },
               { icon: Presentation, label: 'Slides', color: 'bg-white/10 hover:bg-pink-500' },
               { icon: BookOpen, label: 'Lector PDF', color: 'bg-white/10 hover:bg-pink-500' },
               { icon: Monitor, label: 'Pantalla', color: 'bg-white/10 hover:bg-blue-500' },
               { icon: Layout, label: 'Punta Pro', color: 'bg-white/10 hover:bg-blue-500' },
               { icon: Pencil, label: 'Anotar', color: 'bg-white/10 hover:bg-orange-500' },
               { icon: Layers, label: 'Pizarra', color: 'bg-white/10 hover:bg-purple-500' },
               { icon: Youtube, label: 'YouTube', color: 'bg-white/10 hover:bg-red-600' }
             ].map((tool, idx) => (
                <div key={idx} className="group/tool relative">
                    <button className={`w-10 h-10 rounded-xl flex items-center justify-center transition-all ${tool.color}`}>
                        <tool.icon className="w-4 h-4 text-white" />
                    </button>
                    <div className="hidden group-hover/tool:block absolute -top-10 left-1/2 -translate-x-1/2 bg-gray-900 border border-white/10 px-2 py-1 rounded text-[9px] font-black text-white uppercase tracking-widest whitespace-nowrap shadow-2xl">
                        {tool.label}
                    </div>
                </div>
             ))}
          </div>
        </div>

        {/* Sidebar */}
        <div className="w-80 bg-[#141414] border-l border-white/5 flex flex-col shrink-0">
          {/* Sidebar Tabs */}
          <div className="flex border-b border-white/5 p-1">
             {[
               { id: 'chat', icon: MessageSquare, label: 'Chat' },
               { id: 'slides', icon: Presentation, label: 'Slides' },
               { id: 'lector', icon: BookOpen, label: 'Lector' },
               { id: 'personas', icon: Users, label: 'Personas' },
               { id: 'youtube', icon: Youtube, label: 'YouTube' }
             ].map((tab) => (
                <button 
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex-1 flex flex-col items-center py-2 transition-all ${activeTab === tab.id ? 'bg-white/5 border-b-2 border-pink-500' : 'opacity-40 hover:opacity-100 hover:bg-white/5'}`}
                >
                  <tab.icon className={`w-3.5 h-3.5 mb-1 ${activeTab === tab.id ? 'text-pink-500' : 'text-white'}`} />
                  <span className={`text-[9px] font-black uppercase tracking-tighter ${activeTab === tab.id ? 'text-white' : 'text-white/60'}`}>{tab.label}</span>
                </button>
             ))}
          </div>

          {/* Sidebar Content (Chat Example) */}
          <div className="flex-1 overflow-hidden flex flex-col p-4">
             {activeTab === 'chat' ? (
                <>
                  <div className="flex-1 flex flex-col justify-end gap-3 text-center opacity-40 py-20">
                     <MessageSquare className="w-8 h-8 mx-auto mb-2" />
                     <p className="text-xs font-bold text-white/80">No hay mensajes aún</p>
                     <p className="text-[10px] text-white/40">Tus espectadores aparecerán aquí pronto</p>
                  </div>
                  
                  {/* Fake Chat Box at bottom */}
                  <div className="p-2 bg-white/5 rounded-2xl border border-white/5 space-y-3">
                     <div className="flex items-center gap-2">
                        <div className="w-6 h-6 rounded-full bg-pink-500 flex items-center justify-center text-[10px] font-black">A</div>
                        <span className="text-[10px] font-black text-white/90">Alejandro Dorantes</span>
                     </div>
                     <div className="flex flex-wrap gap-2 px-1">
                        {['😂', '❤️', '🔥', '👏', '🎉', '🤩', '👍', '🙌', '💖', '✨'].map((e, idx) => (
                           <span key={idx} className="text-base cursor-pointer hover:scale-125 transition-transform">{e}</span>
                        ))}
                     </div>
                     <div className="relative">
                        <input 
                           type="text" 
                           placeholder="Enviar mensaje..." 
                           disabled
                           className="w-full bg-[#1a1a1a] border border-white/10 rounded-xl py-2.5 px-4 text-xs text-white/40 font-medium"
                        />
                     </div>
                  </div>
                </>
             ) : (
                <div className="flex-1 flex items-center justify-center text-center px-4">
                   <div>
                      <Info className="w-8 h-8 text-white/20 mx-auto mb-3" />
                      <h4 className="text-xs font-black text-white/80 uppercase tracking-widest mb-1">Módulo en Reposo</h4>
                      <p className="text-[10px] text-white/40 leading-relaxed">Este es un simulador visual. En el Studio funcional, aquí podrás gestionar tus {activeTab}.</p>
                   </div>
                </div>
             )}
          </div>
        </div>
      </div>
    </div>
  );
}
