import { jsPDF } from 'jspdf';

export const CONTRACT_VERSION = '1.0.0';

export const CONTRACT_TEXT = `
CONTRATO DE PRESTACIÓN DE SERVICIOS DIGITALES Y GESTIÓN DE BENEFICIOS

CONTRATO QUE CELEBRAN POR UNA PARTE “GO POCKET LIVE” (EN ADELANTE “LA PLATAFORMA”) Y POR LA OTRA, EL USUARIO REGISTRADO COMO CREADOR (EN ADELANTE EL “CREADOR”), AL TENOR DE LAS SIGUIENTES DECLARACIONES Y CLÁUSULAS:

DECLARACIONES

I. LA PLATAFORMA declara ser una entidad legalmente constituida, propietaria de la aplicación y entorno digital denominado Go Pocket Live, cuyo objeto es facilitar la interacción y el envío de incentivos económicos digitales ("Regalos" o "Donaciones") entre usuarios.

II. EL CREADOR declara, bajo protesta de decir verdad, ser una persona física con plena capacidad legal, que cuenta con una presencia activa y vigente en redes sociales de terceros y que desea utilizar las herramientas de monetización de La Plataforma.

CLÁUSULAS

PRIMERA. OBJETO. El presente contrato tiene por objeto regular la relación entre La Plataforma y el Creador, mediante la cual este último podrá recibir beneficios económicos derivados de "Regalos" o "Donaciones" realizados por otros usuarios dentro de Go Pocket Live, a cambio de la creación y difusión de contenido digital.

SEGUNDA. DECLARACION DE CREADOR DE CONTENIDO. Para efectos del presente contrato, el Creador reconoce su estatus como figura pública digital y se obliga a mantener sus cuentas externas vinculadas en un estado activo y vigente. El Creador garantiza que el contenido que difunde cumple con las normas de comunidad de dichas redes y que cuenta con una audiencia real y verificable.

TERCERA. ESQUEMA DE RETENCIONES FISCALES Y FUNDAMENTACIÓN LEGAL

3.1. Naturaleza de la Retención: El Creador reconoce y acepta que LA PLATAFORMA, en su carácter de co agregador, está obligada a actuar como agente retenedor de impuestos federales conforme al Título IV, Capítulo II, Sección II de la Ley del Impuesto sobre la Renta (De los ingresos por actividades empresariales con base en plataformas tecnológicas) y el Capítulo III BIS de la Ley del Impuesto al Valor Agregado.

3.2. Escenarios de Retención: El monto neto a dispersar por concepto de "Regalos" o "Donaciones" se calculará aplicando las retenciones vigentes al valor bruto de la transacción, bajo los siguientes supuestos:

A) OMISIÓN DE RFC (Tasa Máxima): En caso de que el Creador no proporcione su clave del Registro Federal de Contribuyentes (RFC) con homoclave, o que este no sea validado ante el Servicio de Administración Tributaria (SAT), LA PLATAFORMA aplicará una retención del 36% (treinta y seis por ciento), fundamentada en:
- 20% de ISR: Conforme al Artículo 113-A, último párrafo de la LISR, que establece dicha tasa para quienes no proporcionen su clave de RFC.
- 16% de IVA: Conforme al Artículo 18-J, fracción II, inciso a) de la LIVA, que obliga a la retención del 100% del impuesto causado cuando no se proporcione el RFC.

B) CON RFC VALIDADO (Tasa Preferencial): Cuando el Creador proporcione su RFC y este corresponda al Régimen de Actividades Empresariales con ingresos a través de Plataformas Tecnológicas, LA PLATAFORMA aplicará la retención del 16% (dieciséis por ciento), fundamentada en:
- 1% de ISR: (Nota: Se aplica la tasa fija vigente del Artículo 113-A, fracción III de la LISR para servicios y contenidos).
- 8% de IVA: Correspondiente al 50% del impuesto causado, según lo dispuesto en el Artículo 18-J, fracción II, inciso b) de la LIVA para usuarios con RFC registrado.

3.3. Entero de Impuestos: El Creador acepta que los montos retenidos serán entregados directamente al SAT. LA PLATAFORMA pondrá a disposición del Creador el Comprobante Fiscal Digital por Internet (CFDI) de Retenciones e Información de Pagos correspondiente, dentro de los plazos legales establecidos.

CUARTA. CONSENTIMIENTO EXPRESO. El Creador manifiesta su libre y pleno consentimiento respecto a las tasas de retención mencionadas en la Cláusula Tercera. Entiende y acepta que dichas deducciones son requisito indispensable para la dispersión de los fondos y que estas se realizan conforme a las disposiciones legales para el ejercicio de actividades económicas en entornos digitales. El Creador libera a La Plataforma de cualquier reclamo posterior derivado de dichas retenciones fiscales.

QUINTA. NATURALEZA DE LOS INGRESOS. El Creador acepta que los montos percibidos se consideran ingresos por actividades tecnológicas/digitales. La Plataforma no garantiza un monto mínimo de ingresos, ya que estos dependen exclusivamente de la voluntad de los usuarios terceros y de la popularidad del contenido del Creador.

SEXTA. COMISIÓN POR GESTIÓN DE PLATAFORMA. Independientemente de las retenciones fiscales, el Creador acepta que La Plataforma cobra una comisión fija por uso de infraestructura y procesamiento de pagos, dicho porcentaje será del 10% sobre el valor bruto, la cual será detallada en el panel de control del usuario previo a cada retiro. Go pocket se reserva el derecho de modificar, actualizar, adicionar o eliminar, en cualquier momento y a su entera discreción, los términos, condiciones, políticas de monetización y comisiones establecidas en el presente contrato, así como las funciones y características de la aplicación Go Pocket Live. Cualquier modificación será comunicada con antelación de al menos 30 días hábiles.

SÉPTIMA. VERIFICACIÓN DE IDENTIDAD. Para procesar cualquier pago, el Creador deberá completar el proceso de verificación de identidad de La Plataforma, con información verídica y comprobable, proporcionando identificación oficial vigente (INE) y datos bancarios que coincidan con la identidad del titular de la cuenta.

OCTAVA. PERFECCIONAMIENTO Y DERECHO DE ADMISIÓN

8.1. Perfeccionamiento del Contrato: El presente instrumento jurídico entrará en vigor y surtirá todos sus efectos legales en el momento en que el Creador remita el documento debidamente firmado (ya sea mediante firma autógrafa digitalizada o firma electrónica simple) y este sea recibido por los sistemas de Go Pocket Live.

8.2. Proceso de Validación y Reserva de Derecho: La recepción del contrato no implica la aceptación automática del Creador en el programa de monetización. LA PLATAFORMA se reserva un periodo de validación para cotejar la documentación proporcionada. En consecuencia, LA PLATAFORMA se reserva el derecho de rechazar la solicitud de registro o de suspender el servicio de manera inmediata, sin responsabilidad alguna, en caso de detectar:
- Incongruencias o irregularidades en la documentación oficial (INE, RFC o Comprobante de Domicilio).
- Falsedad en la información declarada en datos personales.
- Cualquier otra discrepancia que, a juicio de LA PLATAFORMA, represente un riesgo operativo o legal para el ecosistema de Go Pocket Live.

8.3. Notificación de Rechazo: En caso de que la solicitud sea rechazada por las causas anteriormente descritas, se notificará al Creador vía correo electrónico, quedando el presente contrato sin efecto alguno a partir de dicho momento.

NOVENA. JURISDICCIÓN Y LEY APLICABLE. Para la interpretación y cumplimiento del presente contrato, las partes se someten a las leyes de del Estado de Veracruz y a la jurisdicción de sus tribunales competentes, renunciando a cualquier otro fuero por razón de su domicilio presente o futuro.
`;

export function generateCreatorPDF(fullName: string) {
    const doc = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a4',
    });

    const bodyFont = 'helvetica';
    const margin = 20;
    const pageWidth = doc.internal.pageSize.getWidth();
    const contentWidth = pageWidth - margin * 2;
    let y = margin;

    // Título
    doc.setFont(bodyFont, 'bold');
    doc.setFontSize(14);
    const title = 'CONTRATO DE PRESTACIÓN DE SERVICIOS DIGITALES Y GESTIÓN DE BENEFICIOS';
    const titleLines = doc.splitTextToSize(title, contentWidth);
    doc.text(titleLines, margin, y);
    y += titleLines.length * 7 + 5;

    // Cuerpo
    doc.setFont(bodyFont, 'normal');
    doc.setFontSize(10);
    const lines = doc.splitTextToSize(CONTRACT_TEXT.trim(), contentWidth);
    
    // Función para añadir páginas si es necesario
    for (let i = 0; i < lines.length; i++) {
        if (y > 270) {
            doc.addPage();
            y = margin;
        }
        doc.text(lines[i], margin, y);
        y += 5;
    }

    y += 10;
    if (y > 250) {
        doc.addPage();
        y = margin;
    }

    // Firma
    doc.setFont(bodyFont, 'bold');
    doc.text('Equipo GoPocket Live.', margin, y);
    y += 15;
    
    doc.line(margin, y, margin + 80, y); // Línea de firma
    y += 5;
    doc.text(fullName || 'Nombre y Firma del contrayente', margin, y);
    y += 5;
    doc.setFont(bodyFont, 'normal');
    doc.text(`Fecha: ${new Date().toLocaleDateString('es-MX')}`, margin, y);
    y += 5;
    doc.setFontSize(8);
    doc.text(`Versión del contrato: ${CONTRACT_VERSION}`, margin, y);

    // Guardar
    doc.save(`Contrato_Creador_${fullName.replace(/\s+/g, '_')}.pdf`);
}
