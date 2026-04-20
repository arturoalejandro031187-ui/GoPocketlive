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
        title: 'Panel de Master Class',
        image: '/images/ayuda/masterclass_teacher_pro.png',
        description: 'Panel de Master Class diseñado para maestros y líderes. Optimizado para impartir clases interactivas o coordinar trabajos en equipo con herramientas colaborativas en tiempo real.',
        content: [
            {
                iconImage: '/images/ayuda/icons/icon_wallet.png',
                q: 'Monedero Virtual (Ganancias en Vivo)',
                a: '**Función Principal:** Monitorear tus ingresos y contribuciones económicas en tiempo real.\n\n**Descripción Amplia:** Este botón es tu centro financiero dentro del Studio. Centraliza y muestra en tiempo real tu balance actual y las ganancias acumuladas durante la sesión por medio de donaciones temporales, suscripciones activas o acceso pagado a salas privadas. Al darle clic, te despliega un panel detallado donde puedes gestionar tus retiros hacia cuenta bancaria, revisar el historial de transacciones emitidas o configurar objetivos de monetización. Mantener este indicador siempre visible en la pantalla garantiza una total transparencia económica de parte de la plataforma y te permite reaccionar para agradecer de inmediato en voz alta a los alumnos que contribuyan económicamente a tu contenido, fortaleciendo el lazo y estimulando una mayor interacción.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_views.png',
                q: 'Contador de Audiencia (Vistas Simúltaneas)',
                a: '**Función Principal:** Proporcionar métricas instantáneas sobre la cantidad de alumnos o participantes formalmente conectados.\n\n**Descripción Amplia:** Este indicador es el termómetro de retención de tu clase. Con un vistazo rápido, puedes saber exactamente cuántos estudiantes de los invitados están prestando atención a tu transmisión de manera recurrente en ese preciso momento. Es una métrica fundamental para evaluar el impacto de tu exposición; por ejemplo, si observas que la audiencia aumenta exponencialmente durante un tema polémico o muy específico, es el momento ideal estratégico para lanzar un nuevo llamado a la acción comercial o abordar las partes orgánicamente más críticas del temario sabiendo que tu mensaje será recibido por la mayoría absoluta. Su integración evita que abras pestañas de software externas de conteo.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_share.png',
                q: 'Botón de Distribución Externa (Compartir Enlace)',
                a: '**Función Principal:** Generar y distribuir masivamente invitaciones directas a tu Masterclass a través de metadatos o enlaces cifrados.\n\n**Descripción Amplia:** Esta herramienta es tu motor principal orgánico de convocatoria. Al activarla desde tu panel central, se despliega rápidamente una modal que genera automáticamente un enlace copiabale o botones integrados orientados a plataformas de terceros para acceder hacia tu sala de transmisión. Permite invitar con pre-aprobación a nuevos colaboradores hacia tu pizarra, convocar urgidamente por mensaje silencioso a alumnos importantes que han demorado en llegar o postear ágilmente la señal de inicio de la docencia en grupos de difusión, todo sin irrumpir en el avance de tu plática.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_record.png',
                q: 'Grabación de Emisión (Control VOD)',
                a: '**Función Principal:** Iniciar, gestionar pausas directas o finalizar por completo la captura de video renderizado para su alojamiento en nube.\n\n**Descripción Amplia:** Esta herramienta consolida todo tu esfuerzo impartido hacia un activo final reutilizable enfocado a monetización secundaria o repaso académico. Pulsar este botón —identificado con el distintivo universal de grabación rojo— le indica transparentemente a nuestros servidores de alta demanda que arranquen con la confección de una copia espejo inalterada y a calidad técnica fuente de tu Masterclass original. El sistema encapsula inteligentemente tu voz base, el material periférico del Lector PDF proyectado, tus Diapositivas exactas e interacciones. Tener el control manual te faculta también para crear cortes invisibles temporalmente al apagar la señal por segundos y evitar disrupciones tediosas en tus futuros cursos empaquetados.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_mic.png',
                q: 'Control de Audio (Micrófono)',
                a: '**Función Principal:** Gestionar la transmisión de voz del maestro en tiempo real hacia el aula virtual.\n\n**Descripción Amplia:** Este botón es el mando central de comunicación auditiva. Con un solo clic, el maestro puede mutear (silenciar) o desmutear su línea de audio instantáneamente. Es una herramienta indispensable para mantener la profesionalidad durante la clase; por ejemplo, permite silenciar tu micrófono rápidamente para evitar que el ruido de fondo interrumpa mientras los alumnos ven un video de YouTube sincronizado o mientras están enfocados resolviendo una actividad en equipo. Su diseño limpio e indicativo te asegura saber en todo momento si tu audiencia te está escuchando con la calidad de audio HD optimizada de la plataforma.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_cam.png',
                q: 'Control de Video (Cámara)',
                a: '**Función Principal:** Gestionar la transmisión visual del rostro y el entorno del maestro hacia los alumnos.\n\n**Descripción Amplia:** Este botón es tu puente visual directo con la audiencia, un elemento fundamental para mantener el contacto humano, la empatía y la retención de la atención durante el aprendizaje online. Al presionarlo, puedes encender o apagar tu señal de video al instante. Es estratégicamente útil desactivar la cámara de forma temporal cuando deseas que los estudiantes concentren el 100% de su atención en un documento complejo en el Lector PDF o en un diagrama clave en la Pizarra Digital, eliminando cualquier distracción. Además, te permite garantizar momentáneamente tu privacidad si necesitas coordinar algo fuera de la pantalla de manera presencial. Cuando está activo, garantiza que los alumnos te vean con la máxima claridad y nitidez profesional que ofrece la resolución HD+/4K de la plataforma.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_win.png',
                q: 'Compartir Pantalla / Ventana',
                a: '**Función Principal:** Proyectar a la audiencia tu escritorio completo, una ventana específica de tu sistema operativo o una pestaña del navegador web.\n\n**Descripción Amplia:** Esta es tu herramienta de colaboración externa por excelencia... Al hacer clic en este icono, abres una ventana de posibilidades ilimitadas para enriquecer tu clase. Es ideal para demostraciones prácticas profundas, como escribir código en vivo desde tu editor favorito, navegar por simuladores dinámicos, analizar grandes volúmenes de datos en hojas de cálculo externas, o mostrar el funcionamiento en tiempo real de cualquier software especializado. Tus alumnos verán todo replicado en sus pantallas con total fidelidad.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_desk.png',
                q: 'Compartir Pantalla Completa (Escritorio)',
                a: '**Función Principal:** Transmitir absolutamente todo lo que sucede en tu monitor principal, ofreciendo una experiencia de clonación de escritorio en vivo hacia toda la clase.\n\n**Descripción Amplia:** A diferencia de la herramienta anterior que aísla solo un programa, este botón captura y comparte tu flujo de trabajo de forma holística. Es el recurso pedagógico perfecto cuando impartes temarios complejos que requieren la interacción de múltiples programas al mismo tiempo sin interrupciones. Eliminas transiciones ciegas y garantizas que los estudiantes vean cada movimiento de tu cursor logrando un tutorial inmersivo de principio a fin.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_slides.png',
                q: 'Proyección Frontal de Diapositivas',
                a: '**Función Principal:** Activar el visor interno de presentaciones para proyectar material teórico estructurado directamente en el aula virtual, de forma nativa.\n\n**Descripción Amplia:** Este botón transforma instantáneamente el entorno de la transmisión en una sala de conferencias de alto impacto visual. Proporcionas a tus estudiantes una experiencia inmersiva y libre de distracciones externas como notificaciones del ordenado. Te otorga el control absoluto del ritmo de la lección avanzando lámina por lámina. Asegurando que tus textos, infografías y diagramas más detallados se lean con absoluta perfección tipográfica en cualquier dispositivo.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_board.png',
                q: 'Pizarra Digital (Lienzo en Blanco)',
                a: '**Función Principal:** Desplegar un lienzo virtual interactivo o activar herramientas de dibujo en tiempo real para ilustrar conceptos de forma gráfica.\n\n**Descripción Amplia:** Su activación dota a la clase de un dinamismo espontáneo indispensable para resolver dudas complejas. Despliega un lienzo completamente en blanco perfecto para desglosar fórmulas matemáticas paso a paso, abocetar mapas mentales, o construir diagramas de flujo que expliquen arquitecturas. Permite mantener la atención de la audiencia exactamente donde tú lo decidas.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_pencil.png',
                q: 'Pluma Inteligente (Anotaciones sobre Pantalla)',
                a: '**Función Principal:** Activar una capa transparente de dibujo superpuesta a cualquier contenido que se esté proyectando en vivo (PDFs, pantallas, videos).\n\n**Descripción Amplia:** Este botón es tu instrumento de precisión pedagógica. Te permite escribir, trazar flechas, encerrar datos estadísticos problemáticos o subrayar variables de código directamente sobre el trabajo que estás compartiendo, todo sin alterar el archivo original. Transforma de inmediato cualquier material rígido en un recurso 100% interactivo y visual para tus tutoreados.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_chat_menu.png',
                q: 'Panel Lateral de Interacción Continua (Chat)',
                a: '**Función Principal:** Habilitar comunicación focalizada y bidireccional mediante mensajes de texto continuos provenientes de tu audiencia central de alumnos.\n\n**Descripción Amplia:** Este panel anclado actúa transversalmente como el núcleo de tu comunicación humana asíncrona dentro del evento. Mientras estás en el calor de una explicación, el menú lateral aísla inteligentemente los flujos verbales masivos de texto provenientes de las gradas, previniendo que los cuadros dinámicos emergentes arruinen tu documento visual proyectado en pantalla principal. Sirve excelentemente como panel de recepción de alertas técnicas inmediatas informales (ej. corrección de un dato errado, o confirmaciones audibles). El entorno te garantiza capturar todo contacto grupal mientras estás de pie o sentado en frente de cientos de alumnos operando.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_pdf_menu.png',
                q: 'Panel Lector y Gestor Estructurado (Lector PDF)',
                a: '**Función Principal:** Desplegar una biblioteca inmersiva integrada que almacene con antelación documentos y textos intensivos puros requeridos en docencia de gran calibre.\n\n**Descripción Amplia:** Esta área lateral fue concebida en exclusiva para un ámbito de alto rigor teórico-académico o entornos jurídicos y médicos donde manejar manuales interminables es fundamental. A diferencia de organizar viñetas rápidas de fotos, arrastrar libros densos de PDF a esta pestaña te genera una estructura perimetral indexada e irrepetible para encontrar sub-capítulos, visualizar el flujo literal con notas formales añadidas al lado u hojear a gran velocidad miles de folios buscando palabras de un tema en concreto todo bajo una interfaz no compartida a la audiencia exterior.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_slides_menu.png',
                q: 'Panel Gestor Integral de Presentaciones (Menú Diapositivas)',
                a: '**Función Principal:** Administrar y previsualizar la escaleta de viñetas, previsualizando el abismo de archivos de diseño estáticos por exponer a tus congregados.\n\n**Descripción Amplia:** Considera la interfaz de Slides Menu el auténtico "teleprompter" visual de la cabina. A través de este acceso tú como líder organizas anticipadamente una cuadrícula ordenada de los materiales ilustrativos de respaldo antes de pasarlos a vista pública en full-screen. El panel en sí está acordonado localmente en tu monitor secundario por lo cual gozas de inmunidad para preseleccionar la secuencia del ritmo natural saltando asimétricamente entre un gráfico u otro sin ser expuesto al usuario.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_people_menu.png',
                q: 'Panel de Administración Demográfica (Personas)',
                a: '**Función Principal:** Brindar un registro global indexado y manipulable de asistencia de individuos presentes controlando permisos restrictivos de cámara y voz.\n\n**Descripción Amplia:** Convoca el censo de control disciplinario central de tu aula albergando en una tabla listada cada conexión presenciando. Esta pestaña supera radicalmente la función de meramente ver el número absoluto de ocupantes debido a la profundidad de mitigación de daños adscrita; con dos clicks sobre una cuenta ruidosa tú logras mutear (enmudecer a la fuerza) una interrupción accidental. O en favor de tus discursos democráticos autorizas en pleno directo los permisos requeridos para promover vocalmente al podio a que un usuario pregunte exponiendo en cámara directa.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_youtube_menu.png',
                q: 'Panel Consola Remota de Integración Audiovisual (YouTube)',
                a: '**Función Principal:** Purgar ruido inyectando la base mundial de videos de YouTube transmitiendo la señal fluida libre de publicidad exterior.\n\n**Descripción Amplia:** Derriba las pesadas paredes técnicas del streaming anticuado abriendo el entorno de YouTube. Al abrir esta categoría lateral accedes al motor robusto GoPocket, blindando la presentación corporativa garantizando que los estudiantes no vean las barras grises distractoras o los anuncios errantes de un explorador web estándar del sistema operativo. Arrojas el ID de enlace puntual y procesas documentales limpios sincrónicamente evaluados donde pausando localmente tú controlas la imagen de cientos al unísono.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_qa_menu.png',
                q: 'Panel Moderado de Dudas Académicas (Q&A)',
                a: '**Función Principal:** Sepultar en una bóveda inviolable los mensajes que requieran respuestas formidables absteniéndolas del rastro difuminado común de saludos.\n\n**Descripción Amplia:** Ambientes grandes generan hilos enormes de saludos o ruido periférico en el Chat normal. Activando la captura de Q&A estableces un filtro prioritario de dudas profundas vertidas por oyentes exigentes. Gozas del mandato supremo seleccionando interrogantes trascendentales clavándolas (Pining) a la gran pantalla general proyectándolas visualmente en superposición y garantizas un foro "Ask Me Anything" (AMA) metódico respondiendo ordenadamente.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_polls_menu.png',
                q: 'Panel Emisor de Evaluaciones Grupales (Encuestas)',
                a: '**Función Principal:** Articular encuadres instantáneos de opciones múltiples para asimilar dictámenes democráticos del grupo en vivo.\n\n**Descripción Amplia:** Fomenta un ecosistema bidireccional puro orquestando cuestionarios de "Opción A o B" desde tu cabina fuerte mientras sigues dictando. Las gráficas de barras estallarán matemáticamente de lado receptor de cada estudiante logrando una recolección tabulada inteligente comprobando retención inmediata sin forrar de spam infinito el log central de convivencia de alumnos agilizando el ritmo de la lección vital.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_material_menu.png',
                q: 'Directorio Nube de Despacho Inmediato (Material)',
                a: '**Función Principal:** Archivar en un solo bloque permanente y accesible todos los documentos, bases de datos o software ajenos para que la clase los descargue orgánicamente.\n\n**Descripción Amplia:** Cesa por siempre la labor desgastante de lanzar uno tras uno links rotos o adjuntos perdidos en caóticas discusiones. Construyes la carpeta "Material" en tu interfaz lateral adjuntando ahí los archivos clave. Tus subscritos pueden abrir dicha bóveda silenciosamente y llevar a cabo las descargas ordenadas del andamiaje externo o software de prueba requerido en tu discurso garantizando homogeneidad ininterrumpida.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_cameras_menu.png',
                q: 'Consola Matriz de Conexiones Físicas Reales (Cámaras)',
                a: '**Función Principal:** Interconectar orígenes hardware físicos y cámaras múltiples puente capturando la transmisión principal sin cierres forzados.\n\n**Descripción Amplia:** Explotado por directores de arte o ingenieros requiriendo múltiples ángulos perimetrales. Ingresando a la pestaña lateral accedes a la circuidad visual activando "Cámaras Cenitales" documentando el cuaderno sobre el escritorio de apoyo, realizando barridos hacia microscopios en salones medicos sin depender de software esotérico complicado como OBS, y blindando la Masterclass uniendo dispositivos capturadores bajo un simple switch visual dentro de tu misma sala corporativa.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_filters_menu.png',
                q: 'Laboratorio IA Render y Esteticismo (Filtros)',
                a: '**Función Principal:** Alteraciones algorítmicas computacionales para corregir iluminación ambiental y difuminar topologías o siluetas de recámara privada (Blur).\n\n**Descripción Amplia:** Proteger tu núcleo de privacidad u hogar es primordial cuando las clases remotas irrumpen. Ingresando asimilas al momento redes neuronales y difuminas (Blur effect) los fondos vergonzosos manteniendo la pulcritud focal a favor unicamente del ponente. Incluye calibraciones cromáticas intensivas nivelando la obscuridad fotográfica sin adición de lámparas externas o forzamientos encriptados.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_access_menu.png',
                q: 'Sistema de Muros Lógicos E Infiltración (Accesos)',
                a: '**Función Principal:** Bloquear las escotillas terminales y llaves perimetrales para detener disrupciones perennes en plena oratoria final.\n\n**Descripción Amplia:** El pilar policíaco que provee tranquilidad inquebrantable activando la llave de cerrojo virtual (Digital Lock). Imposibilita matemáticamente el adentramiento inoportuno general una vez consumado el margen de 15 minutos en curso de una evaluación seria. Permite re-rotar contraseñas dinámicas, expulsando en automático flujos de tráfico tóxico a salas subyacentes o negando accesos despectivos sin arruinar resolutivamente al conglomerado que sí respeta el tiempo y el área Masterclass.'
            },
            {
                iconImage: '/images/ayuda/icons/icon_exit.png',
                q: 'Finalizar Sesión Definitiva (Salir de la Clase)',
                a: '**Función Principal:** Emitir comandos de finalización sistémica que cesan el tráfico RTP global encriptando la telemetría grabada al instante.\n\n**Descripción Amplia:** Este botón actúa como el interruptor maestro irreversible de altísima seguridad de toda tu base de servidores. El botón gordo rojo desconecta pasivamente tus hardware capturadores e induce la bajada del telón sellando al segundo las tablas de analíticas exportables y expulsando de pasillos a estudiantes dispersos. La confirmación dual lo protege del temido apagón accidental asegurando por siempre cortes impecables listos para su re-distribución oficial.'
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
                            
                            {section.image && (
                                <div className="mb-12 rounded-[2.5rem] overflow-hidden border border-gray-100 shadow-2xl bg-black group/img">
                                    <img 
                                        src={section.image} 
                                        alt={section.title} 
                                        className="w-full h-auto opacity-95 group-hover:opacity-100 transition-all duration-700 ease-out" 
                                    />
                                </div>
                            )}

                            {section.content && section.content.length > 0 && (
                                <div className="space-y-4">
                                    {section.content.map((item, iIdx) => {
                                    const uniqueId = `${sIdx}-${iIdx}`;
                                    const isOpen = openIdx === uniqueId;
                                    return (
                                        <div key={iIdx} className={`border transition-colors rounded-xl overflow-hidden ${isOpen ? 'border-gray-200 bg-gray-50/50 shadow-sm' : 'border-gray-100 bg-white'}`}>
                                            <button
                                                onClick={() => setOpenIdx(isOpen ? null : uniqueId)}
                                                className="w-full flex items-center gap-4 px-5 py-3.5 text-left hover:bg-gray-50 transition-colors group/btn"
                                            >
                                                {(item as any).iconImage && (
                                                    <div className="h-8 min-w-[32px] shrink-0 flex items-center justify-center bg-transparent group-hover/btn:scale-110 transition-transform duration-300">
                                                        <img src={(item as any).iconImage} className="h-full w-auto object-contain drop-shadow-sm rounded-sm" alt="" />
                                                    </div>
                                                )}
                                                <span className={`text-[15px] font-semibold transition-colors flex-1 ${isOpen ? 'text-black' : 'text-gray-700 group-hover/btn:text-black'}`}>{item.q}</span>
                                                <div className={`transition-transform duration-300 ${isOpen ? 'rotate-180 text-black' : 'text-gray-300 group-hover/btn:text-gray-400'}`}>
                                                    <DownIcon className="w-4 h-4" />
                                                </div>
                                            </button>
                                            {isOpen && (
                                                <div className="px-5 pb-5 pl-[72px] animate-in fade-in slide-in-from-top-2 duration-300">
                                                    <div className="text-gray-600 text-[14px] leading-relaxed whitespace-pre-line border-l-2 border-gray-100 pl-4 py-1">
                                                        {item.a}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                                </div>
                            )}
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
