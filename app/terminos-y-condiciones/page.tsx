import type { Metadata } from 'next';
import { LegalDocLayout } from '@/components/LegalDocLayout';

export const metadata: Metadata = {
    title: 'Términos y Condiciones | GoPocket Live',
    description: 'Términos y condiciones de uso de GoPocket Live',
};

export default function TerminosPage() {
    return (
        <LegalDocLayout title="Términos y Condiciones">
            <p>
                Este documento describe las condiciones generales de uso de la plataforma GoPocket Live. Para el
                texto legal completo aplicable al ecosistema GoPocket (comercio, pagos y servicios asociados),
                consulta también los términos publicados en el sitio principal de GoPocket cuando corresponda.
            </p>
            <p>
                Al usar GoPocket Live te comprometes a cumplir las leyes aplicables, a respetar a otros usuarios y a
                no utilizar el servicio para actividades ilícitas, fraudulentas o que vulneren derechos de terceros.
            </p>
            <p>
                GoPocket Live puede actualizar estos términos; el uso continuado del servicio después de cambios
                publicados implica tu aceptación de las condiciones vigentes.
            </p>
            <p className="text-sm text-gray-500 pt-4">
                Última actualización: documento resumido para referencia en la app. Sustituye o amplía este contenido
                con el texto aprobado por tu equipo legal.
            </p>
        </LegalDocLayout>
    );
}
