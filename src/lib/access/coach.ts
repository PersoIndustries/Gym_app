/** Name shown for a class coach: the gym's coach list already applies the alias rule per viewer (SQL `box_coaches`); the stored name is only the fallback. */
export function coachLabel(coaches: { user_id: string; full_name: string | null }[], coachId: string | null | undefined, stored: string | null | undefined): string | null {
  const listed = coachId ? coaches.find((c) => c.user_id === coachId)?.full_name?.trim() : "";
  return listed || stored?.trim() || null;
}
