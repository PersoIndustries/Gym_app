import { describe, expect, it } from "vitest";
import { activityPartnerAllowed, eventPartnerAllowed, canAnswerActivity, parseActivityLinks, canSeeEvent, eventLevelLabel, nextEventStatus, facilitiesVisible, isRelevantForPlan, preferredVariant } from "./events";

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
