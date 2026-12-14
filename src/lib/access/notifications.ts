export type NoticeKind = "class_reminder" | "waitlist_promoted" | "class_cancelled" | "class_at_risk" | "wod_published" | "weekly_digest" | "event_new" | "event_closing" | "announcement" | "late_dropout" | "class_done" | "class_notice" | "join_request" | "join_approved" | "event_proposal";

export const NOTICE_GROUPS: { title: string; staff?: true; items: { kind: NoticeKind; label: string; help: string }[] }[] = [
  { title: "Mis clases", items: [
    { kind: "class_reminder", label: "Recordatorio antes de la clase", help: "Una hora antes de cada clase a la que vas o que impartes." },
    { kind: "waitlist_promoted", label: "Plaza conseguida", help: "Cuando pasas de la lista de espera a tener plaza." },
    { kind: "class_at_risk", label: "Clase en riesgo de cancelarse", help: "Si tu clase no llega al mínimo, dos horas antes de la hora límite. El profesor de la clase también lo recibe." },
    { kind: "class_cancelled", label: "Clase cancelada", help: "Cuando se cancela una clase a la que ibas o que impartes." },
    { kind: "wod_published", label: "Entreno publicado", help: "Cuando el profesor avisa de que ya está el contenido de tu clase." },
    { kind: "class_notice", label: "Avisos del profesor", help: "Mensajes del equipo sobre una clase a la que estás apuntado: cambio de sala, de hora, material…" },
    { kind: "class_done", label: "Clase terminada", help: "Un «¡Buen trabajo!» al acabar una clase a la que estabas apuntado, con acceso directo a la foto finish si el gimnasio la tiene activada." },
  ] },
  { title: "Gimnasio y eventos", items: [
    { kind: "weekly_digest", label: "Resumen de los domingos", help: "Los domingos por la tarde, con las clases de la semana siguiente." },
    { kind: "announcement", label: "Comunicados del gimnasio", help: "Cuando la administración envía un mensaje a todos los socios." },
    { kind: "event_new", label: "Nuevos eventos", help: "Cuando se publica un evento del gimnasio o de la comunidad." },
    { kind: "event_closing", label: "Cierre de inscripciones", help: "5 días y 24 horas antes de un evento al que no te has apuntado." },
    { kind: "join_approved", label: "Solicitud aceptada", help: "Cuando un gimnasio acepta tu solicitud para entrar." },
  ] },
  { title: "Si das clases", staff: true, items: [
    { kind: "late_dropout", label: "Bajas de última hora", help: "Cuando alguien se da de baja de tu clase en las dos horas anteriores. No dice quién." },
  ] },
  { title: "Si gestionas socios", staff: true, items: [
    { kind: "join_request", label: "Solicitudes de acceso", help: "Cuando hay solicitudes para entrar en el gimnasio por revisar. Un solo aviso, sin nombres, hasta que las atiendas. Solo llega a quien puede aceptar socios." },
  ] },
];

/** Platform/ops kinds that never appear in mute prefs but are staff-only in the bell. */
const PLATFORM_KINDS = new Set<string>(["event_proposal"]);
const STAFF_KINDS = new Set<string>([
  ...NOTICE_GROUPS.filter((g) => g.staff).flatMap((g) => g.items.map((i) => i.kind)),
  ...PLATFORM_KINDS,
]);
/** True when the notice is for coaches/admins/platform ops, not for every member. */
export const isStaffNotice = (kind: string) => STAFF_KINDS.has(kind);
/** True when the notice is for platform super_admins (not box staff). */
export const isPlatformNotice = (kind: string) => PLATFORM_KINDS.has(kind);

/** Every notice is on unless the person turned it off. */
export const isNoticeOn = (disabled: readonly string[], kind: NoticeKind) => !disabled.includes(kind);

export function setNotice(disabled: readonly string[], kind: NoticeKind, on: boolean): string[] {
  const rest = disabled.filter((k) => k !== kind);
  return on ? rest : [...rest, kind];
}

export const ANNOUNCEMENT_TITLE = { min: 3, max: 60 } as const;
export const ANNOUNCEMENT_BODY = { min: 5, max: 240 } as const;
/** Mirrors SQL send_announcement: returns why a gym announcement cannot be sent, or null. */
export function announcementError(title: string, body: string): string | null {
  const t = title.trim().length, b = body.trim().length;
  if (t < ANNOUNCEMENT_TITLE.min || t > ANNOUNCEMENT_TITLE.max) return `El título debe tener entre ${ANNOUNCEMENT_TITLE.min} y ${ANNOUNCEMENT_TITLE.max} caracteres`;
  if (b < ANNOUNCEMENT_BODY.min || b > ANNOUNCEMENT_BODY.max) return `El mensaje debe tener entre ${ANNOUNCEMENT_BODY.min} y ${ANNOUNCEMENT_BODY.max} caracteres`;
  return null;
}

export const CLASS_NOTICE = { min: 5, max: 200 } as const;
/** Mirrors SQL notify_class: spaces are collapsed before measuring. Returns why the message cannot be sent, or null. */
export const cleanClassNotice = (message: string) => message.replace(/\s+/g, " ").trim();
export function classNoticeError(message: string): string | null {
  const n = cleanClassNotice(message).length;
  return n < CLASS_NOTICE.min || n > CLASS_NOTICE.max ? `El mensaje debe tener entre ${CLASS_NOTICE.min} y ${CLASS_NOTICE.max} caracteres` : null;
}
/** Starting points for the most common class notices; the teacher completes them. */
export const CLASS_NOTICE_TEMPLATES: { label: string; text: string }[] = [
  { label: "Cambio de sala", text: "Cambio de sala: la clase se hará en " },
  { label: "Cambio de hora", text: "Cambio de hora: la clase empezará a las " },
  { label: "Material", text: "Para esta clase trae " },
];

export type NoticeRoute =
  | { to: "/class/$classId"; params: { classId: string }; hash?: "foto" }
  | { to: "/events/$eventId"; params: { eventId: string } }
  | { to: "/calendar" }
  | { to: "/platform/events" }
  | { to: "/admin/members" }
  | { to: "/dashboard" };
/** Where tapping a notice leads: only known in-app screens, anything else goes to the home screen. */
export function noticeRoute(url: string): NoticeRoute {
  const cls = /^\/class\/([0-9a-f-]{36})(#foto)?$/i.exec(url);
  if (cls?.[1]) return { to: "/class/$classId", params: { classId: cls[1] }, ...(cls[2] ? { hash: "foto" as const } : {}) };
  const ev = /^\/events\/([0-9a-f-]{36})$/i.exec(url)?.[1];
  if (ev) return { to: "/events/$eventId", params: { eventId: ev } };
  if (url === "/platform/events") return { to: "/platform/events" };
  if (url === "/admin/members") return { to: "/admin/members" };
  return url === "/calendar" ? { to: "/calendar" } : { to: "/dashboard" };
}

export const unreadNotices = (list: readonly { read_at: string | null }[]) => list.filter((n) => !n.read_at).length;
/** Badge text: nothing when all is read, capped so it fits the bell. */
export const badgeLabel = (unread: number) => (unread <= 0 ? null : unread > 9 ? "9+" : String(unread));

export function noticeAge(iso: string, now: Date): string {
  const min = Math.floor((now.getTime() - new Date(iso).getTime()) / 60000);
  if (min < 1) return "ahora";
  if (min < 60) return `hace ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "ayer" : `hace ${d} días`;
}

/** The bell shows only the last week of notices. */
export const INBOX_DAYS = 7;
export const inboxSince = (now: Date) => new Date(now.getTime() - INBOX_DAYS * 864e5);
export const inInbox = (iso: string, now: Date) => new Date(iso).getTime() >= inboxSince(now).getTime();

export type NoticeTone = "danger" | "warning" | "success" | "announce" | "info";
const TONES: Record<string, NoticeTone> = {
  class_cancelled: "danger", late_dropout: "danger", class_at_risk: "warning", event_closing: "warning", class_notice: "warning",
  waitlist_promoted: "success", class_done: "success", join_approved: "success", announcement: "announce", event_new: "announce", join_request: "announce", event_proposal: "announce",
};
/** How a notice is coloured in the bell: bad news, warnings, good news, gym messages, or plain information. */
export const noticeTone = (kind: string): NoticeTone => TONES[kind] ?? "info";
