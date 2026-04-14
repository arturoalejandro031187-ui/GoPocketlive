import type { Metadata } from 'next';
import { LegalDocLayout } from '@/components/LegalDocLayout';

export const metadata: Metadata = {
    title: 'Política de Privacidad | GoPocket Live',
    description: 'Política de privacidad de GoPocket Live',
};

export default function PrivacidadPage() {
    return (
        <LegalDocLayout title="Política de Privacidad">
            <p>
                GoPocket Live trata datos personales conforme a la legislación aplicable en México y buenas prácticas
                de seguridad. Los datos que nos proporcionas al registrarte o al usar transmisiones en vivo se utilizan
                para prestar el servicio, mejorar la experiencia y cumplir obligaciones legales.
            </p>
            <p>
                Puedes ejercer derechos de acceso, rectificación, cancelación u oposición según corresponda, contactando
                a través de los canales oficiales de soporte indicados en la sección de Ayuda.
            </p>
            <p>
                No vendemos tus datos personales a terceros. Podemos compartir información con proveedores que nos
                ayudan a operar la plataforma (por ejemplo, infraestructura o pagos), bajo acuerdos de confidencialidad.
            </p>
            <p className="text-sm text-gray-500 pt-4">
                Última actualización: resumen informativo. Completa este texto con la política legal definitiva de tu
                organización.
            </p>
        </LegalDocLayout>
    );
}
