import { describe, expect, it } from "vitest";
import { answersFileName, answersPdf, answersText, answersXlsx } from "./answers";

const sheet = {
  title: "Comida de equipo",
  question: "¿Qué menú prefieres?",
  rows: [
    { full_name: "María Muñoz", gym: "Box A", answer: "Vegetariano" },
    { full_name: "Anónimo", gym: "Box B", answer: null },
  ],
};

describe("activity answer exports", () => {
  it("copies the question and all attendees, including anonymous and unanswered rows", () => {
    expect(answersText(sheet)).toBe("Comida de equipo\n¿Qué menú prefieres?\n\nNombre\tGimnasio\tRespuesta\nMaría Muñoz\tBox A\tVegetariano\nAnónimo\tBox B\tSin respuesta");
  });
  it("keeps pasted answers in one table row", () => {
    expect(answersText({ ...sheet, rows: [{ full_name: "Ana", gym: "Box A", answer: "Dos\tplazas\nlibres" }] })).toContain("Ana\tBox A\tDos plazas libres");
  });
  it("creates safe filenames for PDF and Excel", () => {
    expect(answersFileName("Comida: Málaga / 🐱", "pdf")).toBe("respuestas-comida-malaga.pdf");
    expect(answersFileName("🐱", "xlsx")).toBe("respuestas-actividad.xlsx");
  });
  it("generates an actual PDF with long titles and accented answers", async () => {
    const blob = await answersPdf({ ...sheet, title: sheet.title.repeat(8) });
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(1000);
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = reject;
      reader.readAsText(blob);
    });
    expect(text).toContain("%PDF-");
    expect(text).toContain("Vegetariano");
    expect(text).toContain("Sin respuesta");
  });
  it("generates an actual Excel workbook", async () => {
    const blob = await answersXlsx(sheet);
    expect(blob.size).toBeGreaterThan(1000);
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  });
});