import { describe, expect, it } from "vitest";
import { coachLabel } from "./coach";
const list = [{ user_id: "a", full_name: "Rocky" }, { user_id: "b", full_name: "Rocky (Ana Ruiz)" }, { user_id: "c", full_name: " " }];
describe("Nombre del profesor en las clases", () => {
  it("muestra el alias que devuelve la lista del gimnasio en lugar del nombre guardado", () => { expect(coachLabel(list, "a", "Ana Ruiz")).toBe("Rocky"); });
  it("muestra alias y nombre completo cuando la lista es la del equipo", () => { expect(coachLabel(list, "b", "Rocky")).toBe("Rocky (Ana Ruiz)"); });
  it("usa el nombre guardado si el profesor ya no está en la lista o no tiene cuenta", () => { expect(coachLabel(list, "z", "Luis")).toBe("Luis"); expect(coachLabel(list, null, "Luis")).toBe("Luis"); expect(coachLabel(list, "c", "Luis")).toBe("Luis"); });
  it("no devuelve nombre cuando no hay profesor", () => { expect(coachLabel(list, null, null)).toBeNull(); expect(coachLabel([], "a", "  ")).toBeNull(); });
});
