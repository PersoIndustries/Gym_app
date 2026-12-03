export type NoticeKind = "class_reminder" | "waitlist_promoted" | "class_cancelled" | "class_at_risk" | "wod_published" | "weekly_digest" | "event_new" | "event_closing";

export const NOTICE_GROUPS: { title: string; items: { kind: NoticeKind; label: string; help: string }[] }[] = [
  { title: "Mis clases", items: [
    { kind: "class_reminder", label: "Recordatorio antes de la clase", help: "Una hora antes de cada clase a la que vas." },
    { kind: "waitlist_promoted", label: "Plaza conseguida", help: "Cuando pasas de la lista de espera a tener plaza." },
    { kind: "class_at_risk", label: "Clase en riesgo de cancelarse", help: "Si tu clase no llega al mínimo, dos horas antes de la hora límite." },
    { kind: "class_cancelled", label: "Clase cancelada", help: "Cuando se cancela una clase a la que ibas." },
    { kind: "wod_published", label: "Entreno publicado", help: "Cuando el profesor avisa de que ya está el contenido de tu clase." },
  ] },
  { title: "Gimnasio y eventos", items: [
    { kind: "weekly_digest", label: "Resumen de los domingos", help: "Los domingos por la tarde, con las clases de la semana siguiente." },
    { kind: "event_new", label: "Nuevos eventos", help: "Cuando se publica un evento del gimnasio o de la comunidad." },
    { kind: "event_closing", label: "Cierre de inscripciones", help: "5 días y 24 horas antes de un evento al que no te has apuntado." },
  ] },
];

/** Every notice is on unless the person turned it off. */
export const isNoticeOn = (disabled: readonly string[], kind: NoticeKind) => !disabled.includes(kind);

export function setNotice(disabled: readonly string[], kind: NoticeKind, on: boolean): string[] {
  const rest = disabled.filter((k) => k !== kind);
  return on ? rest : [...rest, kind];
}
