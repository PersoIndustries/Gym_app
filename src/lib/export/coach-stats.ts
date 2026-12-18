// Exportación de «Mis datos» del profesor. Las librerías se cargan solo al exportar.
import { classTime, exportSheets, madridDay, monthTitle, type CoachMonthStats } from "@/lib/access/coach-stats";

export const coachStatsFileName = (ext: "pdf" | "xlsx") => `mis-datos.${ext}`;

export async function coachStatsXlsx(months: CoachMonthStats[]): Promise<Blob> {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const sheets = exportSheets(months).map((s) => ({
    sheet: s.name,
    data: [s.head.map((value) => ({ value, fontWeight: "bold" as const })), ...s.rows.map((r) => r.map((value) => ({ value })))],
    columns: s.head.map((_, i) => ({ width: i === 3 ? 28 : 16 })),
  }));
  return writeXlsxFile(sheets).toBlob();
}

const latin = (s: string) => s.replace(/[^\x00-\xFF]/g, "").trim();

export async function coachStatsPdf(months: CoachMonthStats[], gym: string): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF();
  doc.setFontSize(15);
  doc.text(latin(`${gym} · Mis datos`), 14, 16);
  const sheets = exportSheets(months);
  autoTable(doc, {
    startY: 22, head: [sheets[0]!.head.map(latin)], body: sheets[0]!.rows.map((r) => r.map((c) => latin(String(c)))),
    styles: { fontSize: 9, cellPadding: 2 }, headStyles: { fillColor: [40, 40, 40] },
  });
  let y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 22) + 10;
  for (const m of months.filter((x) => x.classes.length)) {
    if (y > 260) { doc.addPage(); y = 16; }
    doc.setFontSize(12);
    doc.text(latin(monthTitle(m.from)), 14, y);
    autoTable(doc, {
      startY: y + 3,
      head: [["Día", "Hora", "Clase", "Reservas", "Asistieron", "Aforo"]],
      body: m.classes.map((c) => [madridDay(c.starts_at), classTime(c.starts_at), c.title, String(c.going), String(c.attended), String(c.capacity)]),
      styles: { fontSize: 8, cellPadding: 1.5 }, headStyles: { fillColor: [40, 40, 40] },
    });
    y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8;
  }
  return doc.output("blob");
}
