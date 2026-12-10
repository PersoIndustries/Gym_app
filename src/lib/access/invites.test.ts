import { describe, expect, it } from "vitest";
import { inviteSaveError, inviteState, isLastUsableInvite } from "./invites";

const now = new Date("2026-12-10T12:00:00Z");
const open = { id: "a", uses: 3, max_uses: null, expires_at: null };
const full = { id: "b", uses: 5, max_uses: 5, expires_at: null };
const old = { id: "c", uses: 0, max_uses: 5, expires_at: "2026-12-01T23:59:59Z" };

describe("access codes", () => {
  it("tells an expired code from one that ran out of uses", () => {
    expect(inviteState(open, now)).toBe("active");
    expect(inviteState(full, now)).toBe("exhausted");
    expect(inviteState(old, now)).toBe("expired");
    expect(inviteState({ ...full, expires_at: "2026-12-01T23:59:59Z" }, now)).toBe("expired");
    expect(inviteState({ ...open, expires_at: "2026-12-31T23:59:59Z" }, now)).toBe("active");
  });
  it("warns only when deleting the last code people can still use", () => {
    expect(isLastUsableInvite([open, full, old], "a", now)).toBe(true);
    expect(isLastUsableInvite([open, full, old], "b", now)).toBe(false);
    expect(isLastUsableInvite([open, { ...open, id: "d" }], "a", now)).toBe(false);
    expect(isLastUsableInvite([open], "missing", now)).toBe(false);
  });
  it("explains a repeated code in plain words", () => {
    expect(inviteSaveError({ code: "23505", message: "duplicate key value violates unique constraint" })).toMatch(/ya existe/);
    expect(inviteSaveError(new Error("Solo el admin puede gestionar códigos"))).toBe("Solo el admin puede gestionar códigos");
  });
});
