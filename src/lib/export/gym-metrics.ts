// Exportación de las métricas del gimnasio (Excel con una hoja por bloque y PDF resumido).
// Las librerías se cargan solo al exportar.
import { exportSheets, monthLabel, type GymMetrics } from "@/lib/access/gym-metrics";

export const gymMetricsFileName = (month: string, ext: "pdf" | "xlsx") => `metricas-${month}.${ext}`;

export async function gymMetricsXlsx(m: GymMetrics): Promise<Blob> {
  const { default: writeXlsxFile } = await import(/* @vite-ignore */ "write-excel-file/browser");
  const sheets = exportSheets(m).map((s) => ({
    sheet: s.name,
    data: [s.head.map((value) => ({ value, fontWeight: "bold" as const })), ...s.rows.map((r) => r.map((value) => ({ value })))],
    columns: s.head.map((_, i) => ({ width: i === 0 ? 30 : 18 })),
  }));
  return writeXlsxFile(sheets).toBlob();
}

// Las fuentes estándar del PDF solo cubren Latin-1 (acentos y ñ sí; emojis no).
const latin = (s: string) => s.replace(/[^\x00-\xFF]/g, "").trim();

export async function gymMetricsPdf(m: GymMetrics, gym: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import(/* @vite-ignore */ "jspdf"), import(/* @vite-ignore */ "jspdf-autotable")]);
  const doc = new jsPDF({ orientation: "landscape" });
  doc.setFontSize(15);
  doc.text(latin(`${gym} · Métricas de ${monthLabel(m.totals.month.slice(0, 7))}`), 14, 16);
  let y = 22;
  for (const s of exportSheets(m).filter((x) => x.name !== "Horarios")) {
    const wide = s.name === "Socios";
    const head = wide ? s.head.slice(0, 10) : s.head;
    doc.setFontSize(12);
    doc.text(latin(s.name), 14, y + 4);
    autoTable(doc, {
      startY: y + 7, head: [head.map(latin)], body: s.rows.map((r) => (wide ? r.slice(0, 10) : r).map((c) => latin(String(c)))),
      styles: { fontSize: 8, cellPadding: 1.5, overflow: "linebreak" }, headStyles: { fillColor: [40, 40, 40] },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
    if (y > 180) { doc.addPage(); y = 14; }
  }
  return doc.output("blob");
}
