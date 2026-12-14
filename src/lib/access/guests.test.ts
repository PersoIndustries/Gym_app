import { describe, expect, it } from "vitest";
import { atRisk, isFull, shouldAutoCancel } from "./attendance";
import { classCountsWithGuests, guestAddStatus, guestFormError, nextWaitlistPromotion } from "./guests";

describe("guestFormError", () => {
  it("exige nombre y nota", () => {
    expect(guestFormError("", "nota")).toBe("Nombre no válido");
    expect(guestFormError("Ana", "  ")).toBe("La nota es obligatoria");
    expect(guestFormError("Ana", "Open day")).toBeNull();
  });
  it("limita longitudes", () => {
    expect(guestFormError("a".repeat(81), "ok")).toBe("Nombre no válido");
    expect(guestFormError("Ana", "n".repeat(201))).toBe("Nota demasiado larga");
  });
});

describe("guestAddStatus y conteos", () => {
  it("manda a waitlist si no hay plaza", () => {
    expect(guestAddStatus(0, 2)).toBe("booked");
    expect(guestAddStatus(2, 2)).toBe("waitlist");
    expect(guestAddStatus(3, 2)).toBe("waitlist");
  });

  it("suma invitados booked a going y waitlist", () => {
    const c = classCountsWithGuests(
      [
        { id: "1", status: "booked", intent: "going" },
        { id: "2", status: "booked", intent: "going" },
        { id: "3", status: "waitlist", intent: "going" },
        { id: "4", status: "declined", intent: "not_going" },
      ],
      [
        { id: "g1", status: "booked" },
        { id: "g2", status: "waitlist" },
      ],
    );
    expect(c).toEqual({ going: 3, maybe: 0, not_going: 1, waitlist: 2, booked: 3 });
  });

  it("con invitados el aforo y el mínimo usan el mismo going", () => {
    const cls = { starts_at: "2026-11-20T18:00:00Z", capacity: 3, min_attendees: 3, cancel_hours_before: 4, status: "scheduled" };
    const c = classCountsWithGuests(
      [{ id: "1", status: "booked", intent: "going" }],
      [{ id: "g1", status: "booked" }, { id: "g2", status: "booked" }],
    );
    expect(isFull(cls, c)).toBe(true);
    expect(shouldAutoCancel(cls, c, new Date("2026-11-20T15:00:00Z"))).toBe(false);
    expect(atRisk(cls, c, new Date("2026-11-20T08:00:00Z"))).toBe(false);
  });

  it("sin mínimo de invitados sigue en riesgo de cancelarse", () => {
    const cls = { starts_at: "2026-11-20T18:00:00Z", capacity: 10, min_attendees: 3, cancel_hours_before: 4, status: "scheduled" };
    const c = classCountsWithGuests(
      [{ id: "1", status: "booked", intent: "going" }],
      [{ id: "g1", status: "booked" }],
    );
    expect(c.going).toBe(2);
    expect(shouldAutoCancel(cls, c, new Date("2026-11-20T15:00:00Z"))).toBe(true);
  });
});

describe("nextWaitlistPromotion", () => {
  it("elige el más antiguo entre socios e invitados", () => {
    expect(nextWaitlistPromotion(
      [{ id: "e1", status: "waitlist", created_at: "2026-12-14T10:00:00Z" }],
      [{ id: "g1", status: "waitlist", created_at: "2026-12-14T09:00:00Z" }],
    )).toEqual({ kind: "guest", id: "g1", at: Date.parse("2026-12-14T09:00:00Z") });

    expect(nextWaitlistPromotion(
      [{ id: "e1", status: "waitlist", created_at: "2026-12-14T08:00:00Z" }],
      [{ id: "g1", status: "waitlist", created_at: "2026-12-14T09:00:00Z" }],
    )).toEqual({ kind: "enrollment", id: "e1", at: Date.parse("2026-12-14T08:00:00Z") });
  });

  it("ignora quien no está en waitlist", () => {
    expect(nextWaitlistPromotion(
      [{ id: "e1", status: "booked", created_at: "2026-12-14T08:00:00Z" }],
      [{ id: "g1", status: "booked", created_at: "2026-12-14T07:00:00Z" }],
    )).toBeNull();
  });
});
