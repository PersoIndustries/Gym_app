import { describe, expect, it } from "vitest";
import { dayKey, eventsOnDay, filterEvents, monthCells, proposalError, safeMonth, shiftMonth, activityPartnerAllowed, eventPartnerAllowed, canAnswerActivity, parseActivityLinks, canSeeEvent, eventLevelLabel, nextEventStatus, facilitiesVisible, isRelevantForPlan, preferredVariant } from "./events";

describe("eventos", () => {
  it("un evento de comunidad publicado lo ve cualquiera, incluso sin sesión", () => {
    expect(canSeeEvent({ scope: "community", status: "published", tenant_id: "A" }, [])).toBe(true);
  });
  it("un evento interno solo lo ven socios de ese box", () => {
    const e = { scope: "box", status: "published", tenant_id: "A" };
    expect(canSeeEvent(e, ["B"])).toBe(false);
    expect(canSeeEvent(e, ["A"])).toBe(true);
  });
  it("un evento de comunidad oculto no lo ve gente de otro box", () => {
    expect(canSeeEvent({ scope: "community", status: "hidden", tenant_id: "A" }, ["B"])).toBe(false);
  });
  it("anuncio segmentado: solo destaca si la cuota incluye la actividad", () => {
    expect(isRelevantForPlan(["hyrox"], ["crossfit"])).toBe(false);
    expect(isRelevantForPlan(["hyrox"], ["hyrox", "crossfit"])).toBe(true);
    expect(isRelevantForPlan(["hyrox"], [])).toBe(true);
  });
});

describe("reservas activables", () => {
  it("si el admin las desactiva, un socio no las ve", () => expect(facilitiesVisible(false, false)).toBe(false));
  it("admins y profesores tampoco ven el menú si está desactivado", () => expect(facilitiesVisible(false, true)).toBe(false));
  it("staff ve el menú cuando está activado", () => expect(facilitiesVisible(true, true)).toBe(true));
});

describe("niveles por ejercicio", () => {
  const v = [{ level: "RX ♂", load_kg: 60, percent_rm: null, reps: null }, { level: "RX ♀", load_kg: 40, percent_rm: null, reps: null }];
  it("resalta el peso del nivel preferido", () => expect(preferredVariant(v, "RX ♀")?.load_kg).toBe(40));
  it("sin nivel preferido no resalta ninguno", () => expect(preferredVariant(v, null)).toBeNull());
});

describe("niveles y revisión de eventos", () => {
  const pub = (scope: string, origin = "gym") => ({ scope, origin, status: "published" });
  it("un gimnasio no publica directamente para toda la comunidad: queda en revisión", () => {
    expect(nextEventStatus("admin", pub("community"))).toBe("review");
    expect(nextEventStatus("admin", pub("community", "external"))).toBe("review");
  });
  it("el evento privado del gimnasio lo publica su admin sin revisión", () => {
    expect(nextEventStatus("admin", pub("box"))).toBe("published");
  });
  it("un evento de gimnasio ya aprobado sigue publicado al editarlo", () => {
    expect(nextEventStatus("admin", pub("community"), pub("community"))).toBe("published");
  });
  it("pasar un evento privado a comunidad, o republicar uno oculto, vuelve a revisión", () => {
    expect(nextEventStatus("admin", pub("community"), pub("box"))).toBe("review");
    expect(nextEventStatus("admin", pub("community"), { scope: "community", origin: "gym", status: "hidden" })).toBe("review");
  });
  it("la propuesta de un profesor espera primero a su gimnasio y, al aprobarla para la comunidad, a Meowscle", () => {
    expect(nextEventStatus("coach", pub("community"))).toBe("pending");
    expect(nextEventStatus("admin", pub("community"), { scope: "community", origin: "gym", status: "pending" })).toBe("review");
  });
  it("un evento externo publicado no tiene dueño: solo la plataforma lo cambia", () => {
    expect(() => nextEventStatus("admin", pub("community", "external"), pub("community", "external"))).toThrow();
    expect(nextEventStatus("platform", pub("community", "external"), pub("community", "external"))).toBe("published");
  });
  it("nombra los cuatro niveles", () => {
    expect(eventLevelLabel({ scope: "community", origin: "official" })).toBe("Oficial Meowscle");
    expect(eventLevelLabel({ scope: "community", origin: "external" })).toBe("Evento externo");
    expect(eventLevelLabel({ scope: "community", origin: "gym" }, "Dys")).toBe("Comunidad · Dys");
    expect(eventLevelLabel({ scope: "box", origin: "gym" })).toBe("Solo socios del box");
  });
});

describe("actividades de un evento", () => {
  it("solo quien ha marcado «Voy» en el evento responde a sus actividades", () => {
    expect(canAnswerActivity("going")).toBe(true);
    expect(canAnswerActivity("interested")).toBe(false);
    expect(canAnswerActivity("not_going")).toBe(false);
    expect(canAnswerActivity(null)).toBe(false);
  });
  it("los enlaces son https y como máximo cinco", () => {
    expect(parseActivityLinks("https://a.es\n https://b.es ")).toEqual(["https://a.es", "https://b.es"]);
    expect(() => parseActivityLinks("http://a.es")).toThrow();
    expect(() => parseActivityLinks(Array.from({ length: 6 }, (_, i) => `https://a.es/${i}`).join("\n"))).toThrow();
  });
});

describe("busco pareja", () => {
  it("no se ofrece en eventos individuales", () => {
    expect(eventPartnerAllowed({ format: "individual" })).toBe(false);
    expect(eventPartnerAllowed({ format: "pairs" })).toBe(true);
    expect(eventPartnerAllowed({ format: "teams" })).toBe(true);
  });
  it("en una actividad solo si está activado", () => {
    expect(activityPartnerAllowed({ allow_partner: false })).toBe(false);
    expect(activityPartnerAllowed({ allow_partner: true })).toBe(true);
  });
});

describe("calendario público", () => {
  const list = [
    { title: "Open Madrid", location: "Madrid", kind: "competition", format: "pairs", starts_at: "2027-03-05T09:00:00", ends_at: "2027-03-07T18:00:00" },
    { title: "10K Valencia", location: "Valencia", kind: "race", format: "individual", starts_at: "2027-03-20T08:00:00", ends_at: "2027-03-20T12:00:00" },
  ];
  it("filtra por texto en nombre o ciudad, tipo y formato", () => {
    expect(filterEvents(list, { q: "valencia" }).map(e => e.title)).toEqual(["10K Valencia"]);
    expect(filterEvents(list, { kind: "competition" }).map(e => e.title)).toEqual(["Open Madrid"]);
    expect(filterEvents(list, { format: "individual", q: "madrid" })).toEqual([]);
    expect(filterEvents(list, {})).toHaveLength(2);
  });
  it("un evento de varios días aparece en cada uno de ellos", () => {
    expect(eventsOnDay(list, "2027-03-06")).toHaveLength(1);
    expect(eventsOnDay(list, "2027-03-08")).toHaveLength(0);
    expect(eventsOnDay(list, "2027-03-20").map(e => e.title)).toEqual(["10K Valencia"]);
  });
  it("el mes empieza en lunes y cambia de año al avanzar", () => {
    const cells = monthCells("2027-03"); // 1 de marzo de 2027 es lunes
    expect(cells[0]).toBe("2027-03-01");
    expect(cells).toHaveLength(31);
    expect(monthCells("2027-05").slice(0, 6)).toEqual([null, null, null, null, null, "2027-05-01"]); // sábado
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2027-01", -1)).toBe("2026-12");
    expect(safeMonth("no-vale", new Date(2027, 2, 9))).toBe("2027-03");
    expect(dayKey(new Date(2027, 2, 9))).toBe("2027-03-09");
  });
  it("con domingo como inicio, el lead del mes cambia", () => {
    expect(monthCells("2027-03", 0)[0]).toBe(null); // 1 marzo 2027 es lunes → un hueco
    expect(monthCells("2027-03", 0)[1]).toBe("2027-03-01");
    expect(monthCells("2027-05", 0)[0]).toBe(null); // 1 mayo 2027 es sábado
    expect(monthCells("2027-05", 0).slice(0, 7)).toEqual([null, null, null, null, null, null, "2027-05-01"]);
  });
});

describe("propuestas de organizadores externos", () => {
  const now = new Date("2027-01-01T00:00:00");
  const ok = { title: "Open Madrid", kind: "competition", format: "pairs", starts_at: "2027-03-05T09:00", ends_at: "2027-03-07T18:00", location: "Madrid", url: "https://open.example", description: "", organization: "", contact_name: "Ana", contact_email: "ana@example.com", contact_phone: "" };
  it("acepta una propuesta completa", () => { expect(proposalError(ok, now)).toBeNull(); });
  it("exige título, lugar, nombre y correo válidos", () => {
    expect(proposalError({ ...ok, title: "A" }, now)).toMatch(/título/);
    expect(proposalError({ ...ok, location: " " }, now)).toMatch(/lugar/);
    expect(proposalError({ ...ok, contact_name: "" }, now)).toMatch(/nombre/);
    expect(proposalError({ ...ok, contact_email: "ana@" }, now)).toMatch(/correo/);
  });
  it("rechaza fechas invertidas, eventos pasados y enlaces sin https", () => {
    expect(proposalError({ ...ok, ends_at: "2027-03-04T09:00" }, now)).toMatch(/fechas/);
    expect(proposalError({ ...ok, starts_at: "2026-11-01T09:00", ends_at: "2026-11-02T09:00" }, now)).toMatch(/terminado/);
    expect(proposalError({ ...ok, url: "http://open.example" }, now)).toMatch(/https/);
    expect(proposalError({ ...ok, contact_phone: "abc" }, now)).toMatch(/teléfono/);
  });
});
