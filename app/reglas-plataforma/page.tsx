import type { Metadata } from 'next';
import { LegalDocLayout } from '@/components/LegalDocLayout';

export const metadata: Metadata = {
    title: 'Reglas de la Plataforma | GoPocket Live',
    description: 'Reglas de convivencia y uso de GoPocket Live',
};

export default function ReglasPage() {
    return (
        <LegalDocLayout title="Reglas de la Plataforma">
            <p>
                Para que GoPocket Live sea un espacio seguro y profesional, todos los usuarios deben respetar estas
                reglas básicas de convivencia.
            </p>
            <ul className="list-disc pl-5 space-y-2">
                <li>Prohibido el acoso, discursos de odio, contenido sexual explícito no permitido o violento.</li>
                <li>No se permite spam, estafas, suplantación de identidad ni manipulación de precios o reputación.</li>
                <li>Respeta la propiedad intelectual: música, marcas y obras de terceros deben contar con los permisos necesarios.</li>
                <li>Cumple con la normativa fiscal y de comercio aplicable a tus ventas y promociones.</li>
            </ul>
            <p>
                El incumplimiento puede conllevar advertencias, suspensión temporal o cierre definitivo de la cuenta,
                según la gravedad y a criterio del equipo de moderación.
            </p>
            <p className="text-sm text-gray-500 pt-4">
                Amplía esta sección con las reglas detalladas de tu comunidad y moderación.
            </p>
        </LegalDocLayout>
    );
}
