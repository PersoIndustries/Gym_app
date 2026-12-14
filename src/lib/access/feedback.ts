/** Espejos puros de submit_app_feedback (validación de formulario). */

export type FeedbackKind = "idea" | "bug";
export type FeedbackStatus = "new" | "read" | "archived";

export const FEEDBACK_KIND_LABEL: Record<FeedbackKind, string> = {
  idea: "Idea",
  bug: "Error",
};

export const FEEDBACK_STATUS_LABEL: Record<FeedbackStatus, string> = {
  new: "Nuevo",
  read: "Leído",
  archived: "Archivado",
};

/** Por qué no se puede enviar, o null si el formulario es válido. */
export function feedbackFormError(title: string, body: string, kind: string): string | null {
  const t = title.trim();
  const b = body.trim();
  const k = kind.trim().toLowerCase();
  if (k !== "idea" && k !== "bug") return "Tipo no válido";
  if (t.length < 1 || t.length > 80) return "Título no válido";
  if (b.length < 1 || b.length > 2000) return "Describe la idea o el fallo";
  return null;
}

/** Quién puede enviar a nivel UI (espejo laxo del RPC). */
export function canSubmitFeedback(opts: {
  authenticated: boolean;
  isPlatformStaff: boolean;
  isActiveMember: boolean;
}): boolean {
  if (!opts.authenticated) return false;
  return opts.isPlatformStaff || opts.isActiveMember;
}
