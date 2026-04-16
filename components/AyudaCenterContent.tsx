'use client';

import { useState } from 'react';
import Link from 'next/link';
import { 
    HelpCircle as HelpIcon, ChevronDown as DownIcon, ChevronUp as UpIcon, 
    MessageSquare as MsgIcon, Mail as MailIcon, 
    Zap as ZapIcon, Info as InfoIcon, Wallet as WalletIcon,
    Presentation as PresentIcon, Layout as LayoutIcon, Smile as SmileIcon,
    ShoppingBag as BagIcon, Shield as ShieldIcon, GraduationCap as GradIcon,
    ExternalLink
} from 'lucide-react';

const SECTIONS = [
    {
        id: 'onboarding-experto',
        title: 'Conceptos Críticos de Inicio',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_onboarding_png_1776196049154.png',
        description: 'Todo lo que un usuario nuevo necesita saber para operar la plataforma sin errores desde el primer segundo.',
        content: [
            {
                q: '¿Cómo inicio mi primer Live y qué debo configurar primero?',
                a: 'Para iniciar tu transmisión, ve al botón "Crear Evento" en tu Dashboard. Aquí es CRÍTICO elegir el tipo de evento correcto:\n\n1. Venta Live: Activa el carrito de compras.\n2. Masterclass: Activa el lector de PDF y pizarra.\n3. Rifa/Sorteo: Activa el módulo de tómbola digital.'
            },
            {
                q: 'El botón "ACTIVAR AUDIO": ¿Por qué es obligatorio?',
                a: 'Los navegadores bloquean el sonido automático. Si no escuchas al streamer, DEBES hacer clic en el botón de audio o tocar cualquier parte de la pantalla.'
            },
            {
                q: 'Gestión de Monedero y GoCoins',
                a: 'Las GoCoins son la moneda interna.\n• Carga: Vía Tarjeta o Transferencia en "Monedero".\n• Regalos: Se restan de tu saldo y se suman al del streamer.\n• Retiros: Los creadores pueden retirar su saldo acumulado semanalmente.'
            }
        ]
    },
    {
        id: 'manual-botones-detallado',
        title: 'Guía del Panel de Control',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_creator_studio_png_1776196081501.png',
        description: 'Explicación de cada icono en la barra de herramientas para creadores.',
        content: [
            {
                q: 'Controles de sesión (Barra Inferior)',
                a: '• Micrófono: Activa/desactiva tu voz.\n• Cámara: Activa tu video.\n• Compartir Pantalla: Proyecta tu ventana o escritorio.\n• Levantar la Mano: Solicita la palabra al host.'
            },
            {
                q: 'Herramientas de Masterclass',
                a: '• Presentación: Proyecta PDFs o imágenes.\n• Pizarra: Lienzo blanco para dibujo y esquemas.\n• Anotaciones: Escribe encima de lo que compartes.'
            }
        ]
    },
    {
        id: 'tienda-virtual-detalles',
        title: 'Tienda: Stickers y Skins',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_interaction_png_1776196065903.png',
        description: 'Economía de personalización y contenido premium.',
        content: [
            {
                q: '¿Qué son los Stickers Premium?',
                a: 'Coleccionables digitales con animaciones 3D. Usarlos te otorga insignias de "Top Fan" en el chat.'
            },
            {
                q: 'Skins de Perfil y Sala',
                a: 'Cambian la apariencia visual de tu perfil y tus salas de Live para diferenciarte del resto.'
            }
        ]
    },
    {
        id: 'masterclass-studio-pro',
        title: 'Studio de Masterclass',
        isSimulator: true,
        description: 'Explora el panel especializado para educación con herramientas diseñadas para una enseñanza fluida.',
        content: [
            {
                q: 'Diferencias del modo Masterclass',
                a: 'Prioriza herramientas de exposición: Lector de PDFs, Pizarra Digital interactiva e integración con YouTube sincronizado.'
            }
        ]
    }
];

export function AyudaCenterContent() {
    const [openIdx, setOpenIdx] = useState<string | null>(null);

    return (
        <div className="max-w-4xl mx-auto px-6 py-20 bg-white">
            <header className="mb-20 text-center">
                <div className="w-16 h-16 bg-pink-500 rounded-2xl flex items-center justify-center mx-auto mb-8 shadow-lg shadow-pink-500/20">
                    <HelpIcon className="w-8 h-8 text-white" />
                </div>
                <h1 className="text-4xl font-extrabold text-gray-900 mb-4 tracking-tight">Centro de Ayuda GoPocket</h1>
                <p className="text-gray-500 text-lg max-w-xl mx-auto font-medium">
                    Guías simplificadas para dominar todas las funciones de la plataforma.
                </p>
            </header>

            <nav className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-32">
                {SECTIONS.map((s, idx) => (
                    <a key={s.id} href={`#${s.id}`} 
                       className="flex flex-col items-center p-6 rounded-2xl border border-gray-100 hover:border-pink-500 hover:bg-pink-50/50 transition-all text-center group">
                        <span className="text-[10px] font-bold text-gray-400 uppercase tracking-widest mb-2 group-hover:text-pink-500">Módulo 0{idx+1}</span>
                        <span className="text-xs font-bold text-gray-800 line-clamp-1">{s.title}</span>
                    </a>
                ))}
            </nav>

            <div className="space-y-40">
                {SECTIONS.map((section, sIdx) => (
                    <section key={section.id} id={section.id} className="scroll-mt-24 border-t border-gray-100 pt-20">
                        <div className="max-w-2xl mx-auto">
                            <div className="mb-12">
                                <span className="text-pink-600 text-[10px] font-black uppercase tracking-[0.2em] mb-4 block">SECCIÓN 0{sIdx + 1}</span>
                                <h2 className="text-3xl font-bold text-gray-900 mb-6 tracking-tight">{section.title}</h2>
                                <p className="text-gray-600 text-lg leading-relaxed font-medium">{section.description}</p>
                            </div>
                            
                            {(section as any).isSimulator ? (
                                <div className="mb-16 p-10 rounded-3xl bg-gray-50 border border-gray-100 text-center">
                                    <div className="w-12 h-12 bg-white rounded-xl flex items-center justify-center mx-auto mb-6 border border-gray-100 shadow-sm text-pink-500">
                                        <PresentIcon className="w-6 h-6" />
                                    </div>
                                    <h3 className="text-xl font-bold text-gray-900 mb-3">Simulador Real Studio Masterclass</h3>
                                    <p className="text-gray-500 text-sm mb-10 max-w-sm mx-auto">Explora el entorno completo de enseñanza en tamaño real para familiarizarte con los controles.</p>
                                    <Link 
                                        href="/ayuda/simulador" 
                                        className="inline-flex items-center gap-3 bg-gray-900 hover:bg-black text-white px-10 py-5 rounded-2xl font-bold transition-all shadow-xl active:scale-95"
                                    >
                                        <ExternalLink className="w-5 h-5" />
                                        Abrir Simulador a Pantalla Completa
                                    </Link>
                                </div>
                            ) : section.image && (
                                <div className="mb-12 rounded-3xl overflow-hidden border border-gray-100 shadow-sm bg-gray-50">
                                    <img src={section.image} alt={section.title} className="w-full h-auto opacity-90 hover:opacity-100 transition-opacity duration-500" />
                                </div>
                            )}

                            <div className="space-y-4">
                                {section.content.map((item, iIdx) => {
                                    const uniqueId = `${sIdx}-${iIdx}`;
                                    const isOpen = openIdx === uniqueId;
                                    return (
                                        <div key={iIdx} className={`border transition-colors rounded-2xl overflow-hidden ${isOpen ? 'border-pink-200 bg-pink-50/20' : 'border-gray-100 bg-white'}`}>
                                            <button
                                                onClick={() => setOpenIdx(isOpen ? null : uniqueId)}
                                                className="w-full flex items-center justify-between p-7 text-left hover:bg-gray-50 transition-colors"
                                            >
                                                <span className={`text-[17px] font-bold transition-colors ${isOpen ? 'text-pink-600' : 'text-gray-900'}`}>{item.q}</span>
                                                <div className={`w-8 h-8 rounded-full flex items-center justify-center transition-all ${isOpen ? 'bg-pink-500 text-white rotate-180' : 'bg-gray-50 text-gray-400'}`}>
                                                    {isOpen ? <UpIcon className="w-4 h-4" /> : <DownIcon className="w-4 h-4" />}
                                                </div>
                                            </button>
                                            {isOpen && (
                                                <div className="px-7 pb-8 animate-in fade-in slide-in-from-top-2 duration-300">
                                                    <div className="pt-6 border-t border-gray-100 text-gray-600 text-base leading-relaxed whitespace-pre-line font-medium">
                                                        {item.a}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </section>
                ))}
            </div>

            <footer className="mt-48 border-t border-gray-100 pt-24 text-center">
                <h2 className="text-3xl font-extrabold text-gray-900 mb-4 tracking-tight">¿Dudas adicionales?</h2>
                <p className="text-gray-500 mb-12 font-medium">Soporte directo para temas técnicos avanzados.</p>
                <div className="flex flex-col sm:flex-row justify-center gap-4">
                    <a href="mailto:soporte@gopocket.com.mx" className="px-10 py-5 rounded-2xl border border-gray-200 font-bold hover:bg-gray-50 transition-all active:scale-95 text-gray-900">soporte@gopocket.com.mx</a>
                    <a href="#" className="px-10 py-5 rounded-2xl bg-gray-900 text-white font-bold hover:bg-black transition-all active:scale-95 shadow-xl">WhatsApp Atención VIP</a>
                </div>
            </footer>
        </div>
    );
}
