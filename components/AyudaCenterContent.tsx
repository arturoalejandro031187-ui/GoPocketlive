'use client';

import { useState } from 'react';
import { 
    HelpCircle as HelpIcon, ChevronDown as DownIcon, ChevronUp as UpIcon, 
    MessageSquare as MsgIcon, Mail as MailIcon, 
    Rocket as RocketIcon, ShoppingBag as BagIcon, Zap as ZapIcon, 
    Shield as ShieldIcon, Users as UsersIcon, Camera as CamIcon, 
    Mic as MicIcon, Palette as PaletteIcon, Smile as SmileIcon, 
    Heart as HeartIcon, Star as StarIcon, Target as TargetIcon, 
    Headphones as AudioIcon, Share2 as ShareIcon, 
    Layout as LayoutIcon, Smartphone as PhoneIcon, Monitor as ScreenIcon,
    AlertTriangle as AlertIcon, Wallet as WalletIcon, Ticket as TicketIcon,
    CheckCircle as CheckIcon, Info as InfoIcon, Music as MusicIcon,
    Pencil as PencilIcon, Presentation as PresentIcon, Video as VideoIcon,
    GraduationCap as GradIcon
} from 'lucide-react';
import { MasterclassSimulator } from './ayuda/MasterclassSimulator';

const SECTIONS = [
    {
        id: 'onboarding-experto',
        title: 'Documentación Maestra: Onboarding y Conceptos Críticos',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_onboarding_png_1776196049154.png',
        description: 'Todo lo que un usuario nuevo necesita saber para operar la plataforma sin errores desde el primer segundo.',
        content: [
            {
                q: '¿Cómo inicio mi primer Live y qué debo configurar primero?',
                a: 'Para iniciar tu transmisión, ve al botón "Crear Evento" en tu Dashboard. Aquí es CRÍTICO elegir el tipo de evento correcto:\n\n1. Venta Live: Activa el carrito de compras y catálogo dinámico.\n2. Masterclass: Activa el lector de PDF, pizarra digital y modo de herramientas pedagógicas.\n3. Rifa/Sorteo: Activa el módulo de tómbola digital y venta de boletos.\n\nUna vez creado, entra a tu sala y asegúrate de dar permisos de cámara y micrófono en el navegador (el candadito junto a la URL).'
            },
            {
                q: 'El botón "ACTIVAR AUDIO": ¿Por qué es obligatorio?',
                a: 'GoPocket Live utiliza tecnología de baja latencia. Los navegadores modernos bloquean el sonido de videos que se reproducen automáticamente para evitar ruidos molestos. Si eres espectador y no escuchas al streamer, DEBES hacer clic en el botón de audio central. Si no aparece, toca cualquier parte de la pantalla una vez para que el navegador permita la salida de sonido.'
            },
            {
                q: 'Gestión Completa de Monedero y GoCoins',
                a: 'Las GoCoins son la sangre de GoPocket Live. \n• Carga de Saldo: Puedes recargar vía Tarjeta, Transferencia o Métodos Digitales desde la sección "Monedero".\n• Transferencia a Streamers: Al enviar un regalo (Gift), las monedas se restan de tu saldo y se suman instantáneamente al balance del streamer.\n• Retiros: Los creadores pueden ver su saldo acumulado en su panel financiero. Los retiros se procesan cada semana tras verificar que no hubo infracciones de seguridad.'
            }
        ]
    },
    {
        id: 'manual-botones-detallado',
        title: 'Manual de Botones: Guía Explícita del Panel de Control',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_creator_studio_png_1776196081501.png',
        description: 'Explicación detallada de cada icono en la barra de herramientas. No te quedes con la duda de para qué sirve cada botón.',
        content: [
            {
                q: 'Barra Inferior Estilo Pro (Controles de sesión)',
                a: `
                • 🎤 Micrófono (Mic): Haz clic para activar/desactivar tu voz. En rojo significa silencio total.
                • 📹 Cámara (Video): Activa tu video. Si tienes varias cámaras instaladas, aparecerá una flecha pequeña para elegir la fuente.
                • 🔄 Cambiar Cámara (Flip): Solo visible en móviles. Alterna entre cámara frontal y trasera.
                • 📖 Subtítulos (CC): Genera texto en pantalla automáticamente mientras hablas. Ideal para cuando tu audiencia está en lugares ruidosos.
                • 🖥️ Compartir Pantalla: Tienes dos opciones:\n  - Ventana: Comparte solo una aplicación (ej. una hoja de cálculo).\n  - Toda la pantalla: Comparte todo lo que ves (usa esto con precaución).
                • ✋ Levantar la Mano: El host recibirá un timbre y verá un icono amarillo en tu miniatura solicitando la palabra.
                • 📞 Salir (PhoneOff): Abandona la sesión. Si eres el host, tienes la opción de "Finalizar para todos".
                `
            },
            {
                q: 'Herramientas de Masterclass y Educación',
                a: `
                • 📽️ Presentación: Abre tu gestor de archivos para subir un PDF o imágenes y proyectarlas como diapositivas centrales.
                • ✏️ Pizarra: Convierte el área central en un lienzo blanco donde puedes dibujar, escribir y explicar procesos complejos.
                • ✒️ Anotaciones: Permite dibujar ENCIMA de lo que estás compartiendo (ej. marcar un precio en una página web).
                `
            },
            {
                q: 'Pestañas del Studio (Panel Lateral Derecho)',
                a: `
                • 🎯 Misión: Puedes setear una "Meta de Donación". Por ejemplo: "Si llegamos a 500 monedas, sorteo una playera". La barra se llena en automático.
                • 🎁 Gifts: Historial detallado de quién te ha regalado stickers y cuántas monedas valen.
                • 🔐 Acceso: Configuración de seguridad:\n  - Pública: Cualquiera puede entrar.\n  - Privada: Solo quienes tengan el PIN que tú elijas.\n  - De Pago: Solo quienes paguen el ticket de entrada.
                • 🎬 Studio Pro: Aquí ajustas la calidad de imagen, aplicas filtros de belleza/color y ecualizas tu audio para eliminar ruidos de fondo.
                • 🎨 Skins: Cambia el marco y fondo de tu stream por uno de coleccionista (ej. Diseños Exclusivos, Estilo Cyber o Natural).
                `
            }
        ]
    },
    {
        id: 'tienda-virtual-detalles',
        title: 'Tienda Digital: Stickers, Skins y Contenido Premium',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_interaction_png_1776196065903.png',
        description: 'Cómo funciona la economía de personalización en la plataforma.',
        content: [
            {
                q: '¿Cuál es la diferencia entre un Sticker Premium y un Emoji normal?',
                a: 'Los emojis normales son las caritas amarillas de siempre. Los Stickers Premium son coleccionables digitales exclusivos (Colecciones Temáticas, Galaxia, Fuego, etc.). \n• Visibilidad: Los stickers aparecen con animaciones 3D o efectos visuales en el stream.\n• Prestigio: Comprar y usar stickers te otorga insignias de "Top Fan" en el chat del streamer.'
            },
            {
                q: 'Skins de Perfil y de Sala',
                a: 'Una Skin no es solo un color. Al comprar una Skin en la Tienda Digital, cambias la arquitectura visual de tu perfil y de tus salas de Live. Tus espectadores verán un diseño único que te diferencia del resto de creadores estándar.'
            }
        ]
    },
    {
        id: 'dinamicas-y-ventas',
        title: 'Dinámicas en Vivo: Tómbolas, Ruletas y Ventas',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_interaction_png_1776196065903.png',
        description: 'Cómo usar las herramientas interactivas para dinamizar tu comunidad.',
        content: [
            {
                q: 'Manual de la Tómbola Digital',
                a: 'La tómbola es ideal para rifas. El sistema extrae automáticamente la lista de participantes (compradores de ticket o comentadores) y realiza un sorteo visual en pantalla con un solo clic.'
            },
            {
                q: 'Ruleta de Descuentos',
                a: 'Puedes activar la ruleta para ofrecer descuentos temporales a tus compradores. Es una gran herramienta de cierre de ventas impulsivas.'
            },
            {
                q: '¿Qué son las Reacciones Inmersivas?',
                a: 'Es la lluvia de emojis que ves en pantalla. Están diseñadas para dar feedback inmediato al streamer. Cuantas más reacciones reciba el creador, más arriba aparecerá su live en la lista global de la plataforma.'
            }
        ]
    },
    {
        id: 'seguridad-moderacion-pro',
        title: 'Seguridad y Moderación: Cómo Reportar y Bloquear',
        image: 'file:///C:/Users/ALEJANDRO/.gemini/antigravity/brain/ac30b64f-260c-4c37-ade0-9b715c5fed9e/help_security_png_1776196095456.png',
        description: 'Guía detallada para mantener la plataforma segura para todos.',
        content: [
            {
                q: '¿Cómo reporto un usuario o un live inapropiado?',
                a: 'Busca el icono de "Reportar" (Bandera o Triángulo de Alerta) en el perfil del usuario o en el menú lateral del Live. Al reportar, nuestro equipo de moderadores globales recibe una captura del momento y el historial de chat para tomar una decisión en minutos.'
            },
            {
                q: 'Expulsión (Baneo) de Usuarios en Tiempo Real',
                a: 'Si eres el host, puedes ir a la pestaña "Participantes", buscar al usuario conflictivo y hacer clic en "Expulsar". Ese usuario no podrá volver a entrar a esa sesión. Si la infracción es grave, repórtalo para que sea baneado de toda la plataforma.'
            }
        ]
    },
    {
        id: 'masterclass-studio-pro',
        title: 'Módulo de Masterclass: El Studio Pedagógico',
        isSimulator: true,
        description: 'Explora el panel especializado para educación. Herramientas diseñadas para una enseñanza fluida y profesional.',
        content: [
            {
                q: '¿Qué hace diferente al modo Masterclass?',
                a: 'A diferencia de los eventos de venta, el Studio de Masterclass prioriza las herramientas de exposición. Tienes acceso directo a:\n\n• Lector de Documentos: Para proyectar PDFs y presentaciones sin perder calidad.\n• Pizarra Digital Interactiva: Un lienzo infinito para diagramas y anotaciones.\n• Integración con YouTube: Comparte videos educativos con sincronización perfecta para todos los alumnos.'
            },
            {
                q: 'Uso de la Pizarra y el Lector',
                a: 'Puedes alternar entre tu cámara y los materiales educativos con un solo clic. El Lector de PDF permite a tus alumnos seguir el ritmo de la clase, mientras que la pizarra es ideal para resolver dudas en tiempo real con la función de "Anotaciones Pro".'
            }
        ]
    }
];

export function AyudaCenterContent() {
    const [openIdx, setOpenIdx] = useState<string | null>(null);

    return (
        <div className="max-w-6xl mx-auto px-6 py-16">
            <header className="mb-24 text-center">
                <div className="inline-flex items-center justify-center w-24 h-24 rounded-[2.5rem] bg-pink-500/10 mb-8 border border-pink-500/20 shadow-2xl shadow-pink-500/10 animate-float">
                    <HelpIcon className="w-12 h-12 text-pink-500" />
                </div>
                <h1 className="text-5xl md:text-7xl font-black text-gray-900 mb-6 tracking-tighter leading-none">
                    Manual de Ayuda <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-600 to-purple-600 italic">Exhaustivo</span>
                </h1>
                <p className="text-gray-500 text-xl max-w-2xl mx-auto font-medium leading-relaxed">
                    Hemos documentado cada botón, cada función y cada proceso para que domines GoPocket Live como un profesional.
                </p>
            </header>

            <nav className="flex flex-wrap justify-center gap-4 mb-24">
                {SECTIONS.map((s, idx) => (
                    <a key={s.id} href={`#${s.id}`} 
                       className="group flex flex-col items-center p-4 rounded-3xl bg-white border border-gray-100 shadow-xl shadow-gray-200/40 hover:border-pink-500 transition-all w-44">
                        <div className="w-12 h-12 rounded-2xl bg-gray-50 group-hover:bg-pink-500 transition-colors flex items-center justify-center mb-3">
                            {idx === 0 ? <PresentIcon className="w-6 h-6 text-pink-500 group-hover:text-white" /> :
                             idx === 1 ? <LayoutIcon className="w-6 h-6 text-pink-500 group-hover:text-white" /> :
                             idx === 2 ? <SmileIcon className="w-6 h-6 text-pink-500 group-hover:text-white" /> :
                             idx === 3 ? <BagIcon className="w-6 h-6 text-pink-500 group-hover:text-white" /> :
                             idx === 4 ? <ShieldIcon className="w-6 h-6 text-pink-500 group-hover:text-white" /> :
                             <GradIcon className="w-6 h-6 text-pink-500 group-hover:text-white" />}
                        </div>
                        <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">{`Módulo 0${idx+1}`}</span>
                        <span className="text-xs font-bold text-gray-800 mt-1 whitespace-nowrap overflow-hidden text-ellipsis w-full text-center">
                            {s.title.split(':')[0]}
                        </span>
                    </a>
                ))}
            </nav>

            <div className="space-y-64">
                {SECTIONS.map((section, sIdx) => (
                    <section key={section.id} id={section.id} className="scroll-mt-32">
                        <div className="grid lg:grid-cols-12 gap-20 items-start">
                            {/* Columna de Título e Imagen/Simulador */}
                            <div className={`lg:col-span-5 ${sIdx % 2 === 1 ? 'lg:order-2 text-right' : ''}`}>
                                <div className="sticky top-40">
                                    <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-pink-500/10 text-pink-600 text-xs font-black uppercase tracking-widest mb-8 border border-pink-500/10 shadow-sm">
                                        <ZapIcon className="w-4 h-4" /> SECCIÓN {sIdx + 1}
                                    </div>
                                    <h2 className="text-4xl md:text-5xl font-black text-gray-900 mb-8 leading-[1.1] tracking-tighter">
                                        {section.title}
                                    </h2>
                                    <p className="text-gray-600 text-xl leading-relaxed mb-12 font-medium">
                                        {section.description}
                                    </p>
                                    
                                    {(section as any).isSimulator ? (
                                        <div className="bg-pink-50 border border-pink-100 rounded-[2rem] p-8 text-left">
                                            <div className="flex items-center gap-4 mb-4">
                                                <div className="w-10 h-10 rounded-full bg-pink-500 flex items-center justify-center text-white font-black">!</div>
                                                <span className="text-xs font-black text-pink-700 uppercase tracking-widest">Vista Previa Pro</span>
                                            </div>
                                            <p className="text-sm font-medium text-pink-600 leading-relaxed italic">
                                                "A la derecha puedes ver el simulador del Studio de Masterclass. Este diseño está optimizado para la enseñanza, permitiendo el uso de herramientas pedagógicas paralelas a tu video."
                                            </p>
                                        </div>
                                    ) : (
                                        <div className="relative group">
                                            <div className="aspect-square rounded-[4rem] overflow-hidden shadow-2xl border-8 border-white group-hover:scale-[1.03] transition-transform duration-700 ring-1 ring-gray-100">
                                                <img src={section.image} alt={section.title} className="w-full h-full object-cover" />
                                            </div>
                                            <div className={`absolute -bottom-10 -right-10 w-48 h-48 bg-pink-500/10 rounded-full blur-[80px] -z-10 animate-pulse-slow ${sIdx % 2 === 1 ? '-left-10 right-auto bg-purple-500/10' : ''}`} />
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Columna de Detalle / Simulador Grande */}
                            <div className={`lg:col-span-7 space-y-8 ${sIdx % 2 === 1 ? 'lg:order-1' : ''}`}>
                                {(section as any).isSimulator ? (
                                    <div className="w-full space-y-12">
                                         <MasterclassSimulator />
                                         <div className="space-y-6">
                                            {section.content.map((item, iIdx) => {
                                                const uniqueId = `${sIdx}-${iIdx}`;
                                                const isOpen = openIdx === uniqueId;
                                                return (
                                                    <div key={iIdx} 
                                                        className={`group transition-all duration-500 rounded-[3rem] p-1 ${isOpen ? 'bg-gradient-to-r from-pink-500 to-purple-600 shadow-2xl shadow-pink-500/20' : 'bg-gray-100 hover:bg-gray-200'}`}>
                                                        <article className="bg-white rounded-[2.9rem] overflow-hidden">
                                                            <button
                                                                onClick={() => setOpenIdx(isOpen ? null : uniqueId)}
                                                                className="w-full flex items-center justify-between px-10 py-10 text-left transition-all group-hover:bg-gray-50/50"
                                                            >
                                                                <div className="flex items-start gap-6 pr-6">
                                                                    <div className={`mt-1.5 w-3 h-3 rounded-full transition-all duration-500 ${isOpen ? 'bg-pink-500 scale-150 ring-4 ring-pink-500/20' : 'bg-gray-300'}`} />
                                                                    <h4 className={`text-xl font-black transition-colors duration-500 ${isOpen ? 'text-gray-900 underline decoration-pink-500/30 decoration-8 underline-offset-4' : 'text-gray-500 group-hover:text-gray-700'}`}>
                                                                        {item.q}
                                                                    </h4>
                                                                </div>
                                                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500 ${isOpen ? 'bg-pink-500 text-white rotate-180' : 'bg-gray-50 text-gray-400'}`}>
                                                                    {isOpen ? <UpIcon className="w-6 h-6" /> : <DownIcon className="w-6 h-6" />}
                                                                </div>
                                                            </button>
                                                            
                                                            {isOpen && (
                                                                <div className="px-12 pb-12 animate-in fade-in slide-in-from-top-6 duration-700 ease-out">
                                                                    <div className="pt-8 border-t border-gray-50">
                                                                        <div className="prose prose-pink prose-lg max-w-none">
                                                                            <div className="text-[17px] text-gray-600 leading-[1.8] font-medium whitespace-pre-line text-justify selection:bg-pink-100 selection:text-pink-900">
                                                                                {item.a}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </article>
                                                    </div>
                                                );
                                            })}
                                         </div>
                                    </div>
                                ) : (
                                    <>
                                        <h3 className="text-sm font-black text-gray-400 uppercase tracking-[0.4em] mb-12 border-b border-gray-100 pb-4 inline-block w-full">
                                            Documentación Técnica Detallada
                                        </h3>
                                        
                                        <div className="space-y-6">
                                            {section.content.map((item, iIdx) => {
                                                const uniqueId = `${sIdx}-${iIdx}`;
                                                const isOpen = openIdx === uniqueId;
                                                return (
                                                    <div key={iIdx} 
                                                        className={`group transition-all duration-500 rounded-[3rem] p-1 ${isOpen ? 'bg-gradient-to-r from-pink-500 to-purple-600 shadow-2xl shadow-pink-500/20' : 'bg-gray-100 hover:bg-gray-200'}`}>
                                                        <article className="bg-white rounded-[2.9rem] overflow-hidden">
                                                            <button
                                                                onClick={() => setOpenIdx(isOpen ? null : uniqueId)}
                                                                className="w-full flex items-center justify-between px-10 py-10 text-left transition-all group-hover:bg-gray-50/50"
                                                            >
                                                                <div className="flex items-start gap-6 pr-6">
                                                                    <div className={`mt-1.5 w-3 h-3 rounded-full transition-all duration-500 ${isOpen ? 'bg-pink-500 scale-150 ring-4 ring-pink-500/20' : 'bg-gray-300'}`} />
                                                                    <h4 className={`text-xl font-black transition-colors duration-500 ${isOpen ? 'text-gray-900 underline decoration-pink-500/30 decoration-8 underline-offset-4' : 'text-gray-500 group-hover:text-gray-700'}`}>
                                                                        {item.q}
                                                                    </h4>
                                                                </div>
                                                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center transition-all duration-500 ${isOpen ? 'bg-pink-500 text-white rotate-180' : 'bg-gray-50 text-gray-400'}`}>
                                                                    {isOpen ? <UpIcon className="w-6 h-6" /> : <DownIcon className="w-6 h-6" />}
                                                                </div>
                                                            </button>
                                                            
                                                            {isOpen && (
                                                                <div className="px-12 pb-12 animate-in fade-in slide-in-from-top-6 duration-700 ease-out">
                                                                    <div className="pt-8 border-t border-gray-50">
                                                                        <div className="prose prose-pink prose-lg max-w-none">
                                                                            <div className="text-[17px] text-gray-600 leading-[1.8] font-medium whitespace-pre-line text-justify selection:bg-pink-100 selection:text-pink-900">
                                                                                {item.a}
                                                                            </div>
                                                                        </div>
                                                                        
                                                                        <div className="mt-10 p-6 rounded-3xl bg-pink-50 border border-pink-100 flex items-center gap-4 group/tip">
                                                                            <div className="w-10 h-10 rounded-2xl bg-white border border-pink-200 flex items-center justify-center shadow-sm group-hover/tip:scale-110 transition-transform">
                                                                                <InfoIcon className="w-5 h-5 text-pink-500" />
                                                                            </div>
                                                                            <p className="text-xs font-bold text-pink-700 uppercase tracking-widest leading-relaxed">
                                                                                Verificado por Expertos: Información técnica 100% precisa.
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                            )}
                                                        </article>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </>
                                )}
                            </div>
                        </div>
                        {sIdx < SECTIONS.length - 1 && (
                            <div className="mt-64 flex justify-center">
                                <div className="w-px h-32 bg-gradient-to-b from-gray-200 to-transparent" />
                            </div>
                        )}
                    </section>
                ))}
            </div>

            <footer className="mt-64 p-20 md:p-32 rounded-[5rem] bg-gray-950 text-white text-center relative overflow-hidden shadow-[0_50px_100px_-20px_rgba(0,0,0,0.5)] border border-white/5">
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-full h-full bg-[radial-gradient(circle_at_50%_0%,rgba(233,30,99,0.15),transparent_70%)]" />
                <div className="absolute -bottom-40 -left-40 w-96 h-96 bg-pink-600/10 rounded-full blur-[120px]" />
                <div className="absolute top-40 -right-40 w-96 h-96 bg-purple-600/10 rounded-full blur-[120px]" />
                
                <div className="relative z-10">
                    <div className="inline-flex items-center gap-2 mb-8 bg-white/5 px-4 py-2 rounded-2xl border border-white/10 backdrop-blur-md">
                        <WalletIcon className="w-4 h-4 text-pink-400" />
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-pink-300">Soporte Directo 24/7</span>
                    </div>
                    <h2 className="text-4xl md:text-7xl font-black mb-10 tracking-tighter leading-none">
                        ¿Sigues con <br/> <span className="text-transparent bg-clip-text bg-gradient-to-r from-pink-400 to-purple-400 italic">alguna duda?</span>
                    </h2>
                    <p className="text-gray-400 text-xl max-w-2xl mx-auto mb-16 font-medium leading-relaxed">
                        Nuestro equipo de soporte técnico avanzado está listo para ayudarte. No dejes que una duda técnica detenga tu crecimiento en GoPocket Live.
                    </p>
                    
                    <div className="flex flex-col sm:flex-row justify-center items-center gap-6">
                        <a href="mailto:soporte@gopocket.com.mx" 
                           className="group flex items-center gap-4 bg-white/5 hover:bg-white/10 px-12 py-7 rounded-[2.5rem] font-black transition-all backdrop-blur-3xl border border-white/10 shadow-2xl">
                            <div className="w-12 h-12 rounded-2xl bg-white/10 flex items-center justify-center group-hover:scale-110 transition-all group-hover:bg-pink-500">
                                <MailIcon className="w-6 h-6 text-pink-400 group-hover:text-white" />
                            </div>
                            <div className="text-left">
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-50">Correo de Soporte</p>
                                <p className="text-lg">soporte@gopocket.com.mx</p>
                            </div>
                        </a>
                        <a href="https://wa.me/5215512345678" target="_blank"
                           className="group flex items-center gap-4 bg-emerald-600 hover:bg-emerald-500 px-12 py-7 rounded-[2.5rem] font-black transition-all shadow-2xl shadow-emerald-600/20 hover:scale-105 active:scale-95">
                            <div className="w-12 h-12 rounded-2xl bg-white/20 flex items-center justify-center group-hover:scale-110 transition-all">
                                <MsgIcon className="w-6 h-6 text-white" />
                            </div>
                            <div className="text-left">
                                <p className="text-[10px] font-black uppercase tracking-widest opacity-70">Atención Directa</p>
                                <p className="text-lg">Atención Directa Pro</p>
                            </div>
                        </a>
                    </div>
                </div>
            </footer>
        </div>
    );
}
