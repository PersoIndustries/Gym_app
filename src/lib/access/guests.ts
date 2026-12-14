/** Espejos puros de invitados en clase (SQL class_guests / class_booked_spots / promote_waitlist). */

export type GuestStatus = "booked" | "waitlist";

export interface GuestLike {
  id: string;
  status: GuestStatus | string;
  created_at?: string;
}

export interface EnrollmentLike {
  id?: string;
  status: string;
  intent?: string;
  created_at?: string;
  user_id?: string | null;
}

/** Conteos de clase incluyendo invitados (espejo de class_attendance + class_booked_spots). */
export function classCountsWithGuests(
  enrollments: EnrollmentLike[],
  guests: GuestLike[],
): { going: number; maybe: number; not_going: number; waitlist: number; booked: number } {
  const memberGoing = enrollments.filter((e) => e.status === "booked" && e.intent === "going").length;
  const guestBooked = guests.filter((g) => g.status === "booked").length;
  const memberWait = enrollments.filter((e) => e.status === "waitlist").length;
  const guestWait = guests.filter((g) => g.status === "waitlist").length;
  return {
    going: memberGoing + guestBooked,
    maybe: enrollments.filter((e) => e.intent === "maybe").length,
    not_going: enrollments.filter((e) => e.intent === "not_going").length,
    waitlist: memberWait + guestWait,
    booked: memberGoing + guestBooked,
  };
}

/** Status al añadir invitado según plazas ya ocupadas (espejo de add_class_guest). */
export function guestAddStatus(bookedSpots: number, capacity: number): GuestStatus {
  return bookedSpots >= capacity ? "waitlist" : "booked";
}

/** Validación de nombre/nota (espejo de checks SQL). */
export function guestFormError(name: string, note: string): string | null {
  const nm = name.trim();
  const nt = note.trim();
  if (nm.length < 1 || nm.length > 80) return "Nombre no válido";
  if (nt.length < 1) return "La nota es obligatoria";
  if (nt.length > 200) return "Nota demasiado larga";
  return null;
}

type WaitCandidate = { kind: "enrollment" | "guest"; id: string; at: number };

/** Quién entra al liberar una plaza: FIFO conjunto por created_at (espejo de promote_waitlist). */
export function nextWaitlistPromotion(
  enrollments: EnrollmentLike[],
  guests: GuestLike[],
): WaitCandidate | null {
  const e = enrollments
    .filter((x) => x.status === "waitlist" && x.id)
    .map((x) => ({ kind: "enrollment" as const, id: x.id!, at: Date.parse(x.created_at ?? "") || 0 }))
    .sort((a, b) => a.at - b.at)[0];
  const g = guests
    .filter((x) => x.status === "waitlist")
    .map((x) => ({ kind: "guest" as const, id: x.id, at: Date.parse(x.created_at ?? "") || 0 }))
    .sort((a, b) => a.at - b.at)[0];
  if (!e && !g) return null;
  if (!g) return e ?? null;
  if (!e) return g;
  return e.at <= g.at ? e : g;
}
