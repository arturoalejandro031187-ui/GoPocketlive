import { jsPDF } from 'jspdf';

export type PdfSection = { heading: string; lines: string[] };

/**
 * Genera un PDF simple (A4) para informes del panel admin (usuarios / GoCoins / etc.).
 */
export function buildAdminPdfBlob(title: string, sections: PdfSection[], subtitle?: string): Blob {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const margin = 40;
    const maxW = 515;
    let y = 48;

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text(title, margin, y);
    y += 22;
    if (subtitle) {
        doc.setFontSize(9);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(80, 80, 80);
        doc.text(subtitle, margin, y);
        doc.setTextColor(0, 0, 0);
        y += 18;
    }

    doc.setFontSize(9);
    for (const sec of sections) {
        if (y > 720) {
            doc.addPage();
            y = 48;
        }
        doc.setFont('helvetica', 'bold');
        doc.text(sec.heading, margin, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        for (const line of sec.lines) {
            const parts = doc.splitTextToSize(line, maxW);
            if (y + parts.length * 11 > 780) {
                doc.addPage();
                y = 48;
            }
            doc.text(parts, margin, y);
            y += parts.length * 11 + 2;
        }
        y += 10;
    }

    return doc.output('blob');
}

export function triggerPdfDownload(blob: Blob, filename: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}
