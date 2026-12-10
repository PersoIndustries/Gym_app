export type InviteLike = { id: string; uses: number; max_uses: number | null; expires_at: string | null };
export type InviteState = "active" | "expired" | "exhausted";

/** Mirrors SQL join_tenant_with_code: an expired code is refused before an exhausted one. */
export function inviteState(i: InviteLike, now = new Date()): InviteState {
  if (i.expires_at && new Date(i.expires_at).getTime() < now.getTime()) return "expired";
  if (i.max_uses !== null && i.uses >= i.max_uses) return "exhausted";
  return "active";
}
export const INVITE_STATE_LABEL: Record<InviteState, string> = { active: "Disponible", expired: "Caducado", exhausted: "Agotado" };

/** True when deleting this code leaves the gym without any code new members can still use. */
export function isLastUsableInvite(list: readonly InviteLike[], id: string, now = new Date()): boolean {
  const target = list.find((i) => i.id === id);
  if (!target || inviteState(target, now) !== "active") return false;
  return !list.some((i) => i.id !== id && inviteState(i, now) === "active");
}

/** Turns a failed save into a message the admin can act on. */
export function inviteSaveError(e: unknown): string {
  const code = e && typeof e === "object" && "code" in e ? String(e.code) : "";
  const msg = e && typeof e === "object" && "message" in e ? String(e.message) : "";
  if (code === "23505" || /duplicate key/i.test(msg)) return "Ese código ya existe. Elige otro distinto.";
  return msg || "No se pudo guardar el código";
}
