// Exportación de las respuestas a la pregunta de una actividad (portapapeles, PDF y Excel).
// Las librerías de PDF/Excel se cargan solo al exportar.
export type AnswerRow = { full_name: string; gym: string; answer: string | null };
type Sheet = { title: string; question: string; rows: AnswerRow[] };

const HEAD = ["Nombre", "Gimnasio", "Respuesta"] as const;
const cells = (r: AnswerRow) => [r.full_name, r.gym, r.answer?.trim() || "Sin respuesta"];

/** Texto tabulado: se pega como tabla en una hoja de cálculo y se lee bien en un chat. */
export const answersText = ({ title, question, rows }: Sheet) =>
  [title, question, "", HEAD.join("\t"), ...rows.map(r => cells(r).map(c => c.replace(/\s+/g, " ")).join("\t"))].join("\n");

export const answersFileName = (title: string, ext: "pdf" | "xlsx") =>
  `respuestas-${title.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "actividad"}.${ext}`;

export async function answersXlsx({ title, question, rows }: Sheet): Promise<Blob> {
  // @vite-ignore: el paquete puede faltar en installs parciales; no debe tumbar la página del evento.
  const { default: writeXlsxFile } = await import(/* @vite-ignore */ "write-excel-file/browser");
  const data = [
    [{ value: title, fontWeight: "bold" as const }],
    [{ value: question }],
    [],
    HEAD.map(value => ({ value, fontWeight: "bold" as const })),
    ...rows.map(r => cells(r).map(value => ({ value, wrap: true }))),
  ];
  return writeXlsxFile(data, { columns: [{ width: 28 }, { width: 24 }, { width: 60 }] }).toBlob();
}

// Las fuentes estándar del PDF solo cubren Latin-1 (acentos y ñ sí; emojis no).
const latin = (s: string) => s.replace(/[^\x00-\xFF]/g, "").trim();

export async function answersPdf({ title, question, rows }: Sheet): Promise<Blob> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import(/* @vite-ignore */ "jspdf"),
    import(/* @vite-ignore */ "jspdf-autotable"),
  ]);
  const doc = new jsPDF();
  doc.setFontSize(15);
  const heading = doc.splitTextToSize(latin(title), 180) as string[];
  doc.text(heading, 14, 18);
  const questionY = 20 + heading.length * 7;
  doc.setFontSize(11);
  const q = doc.splitTextToSize(latin(question), 180) as string[];
  doc.text(q, 14, questionY);
  autoTable(doc, {
    startY: questionY + q.length * 5 + 3, head: [[...HEAD]], body: rows.map(r => cells(r).map(latin)),
    styles: { fontSize: 10, cellPadding: 2, overflow: "linebreak" }, headStyles: { fillColor: [40, 40, 40] },
    columnStyles: { 0: { cellWidth: 45 }, 1: { cellWidth: 40 } },
  });
  return doc.output("blob");
}

export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; }
    catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
