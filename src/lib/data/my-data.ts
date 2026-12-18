import { supabase } from "@/integrations/supabase/client";
import { result } from "@/lib/data/gym";

export interface MyDataExport {
  exported_at: string;
  account: { email: string | null; full_name: string | null; alias: string | null; bio: string | null; hide_attendance: boolean; show_alias: boolean; preferred_level_name: string | null };
  health_notes: string | null;
  memberships: { gym: string; role: string; status: string }[];
  plans: { gym: string; plan: string; status: string; starts_on: string; ends_on: string | null }[];
  classes: { gym: string; title: string; starts_at: string; status: string; intent: string; attended: boolean | null }[];
  records: { exercise: string; value: number; recorded_on: string }[];
  facility_reservations: { gym: string; space: string; starts_at: string; ends_at: string; status: string }[];
  events: { gym: string; title: string; intent: string; category: string | null; looking_for_partner: boolean; note: string | null }[];
  event_activities: { activity: string; intent: string; answer: string | null; note: string | null }[];
}

const gymName = (row: { tenants?: { name: string } | { name: string }[] | null }) => {
  const t = row.tenants;
  return (Array.isArray(t) ? t[0]?.name : t?.name) ?? "Gimnasio";
};

/** Paquete de datos personales del usuario autenticado, limitado a lo que ya puede leer. */
export async function loadMyData(userId: string, email: string | null): Promise<MyDataExport> {
  const [profile, health, members, plans, enrollments, records, reservations, events, activities] = await Promise.all([
    supabase.from("profiles").select("full_name,alias,bio,hide_attendance,show_alias,preferred_level_name").eq("id", userId).maybeSingle(),
    supabase.from("member_health_notes").select("notes").eq("user_id", userId).maybeSingle(),
    supabase.from("tenant_members").select("role,status,tenants(name)").eq("user_id", userId),
    supabase.from("user_memberships").select("status,starts_on,ends_on,membership_plans(name),tenants(name)").eq("user_id", userId),
    supabase.from("class_enrollments").select("status,intent,attended,classes(title,starts_at),tenants(name)").eq("user_id", userId),
    supabase.from("personal_records").select("value,recorded_on,exercises(name)").eq("user_id", userId),
    supabase.from("facility_reservations").select("starts_at,ends_at,status,facilities(name),tenants(name)").eq("user_id", userId),
    supabase.from("event_participants").select("intent,category,looking_for_partner,note,community_events(title),tenants(name)").eq("user_id", userId),
    supabase.from("event_activity_participants").select("intent,answer,note,event_activities(title)").eq("user_id", userId),
  ]);
  if (profile.error) throw profile.error;
  if (health.error) throw health.error;
  const p = profile.data;
  return {
    exported_at: new Date().toISOString(),
    account: {
      email,
      full_name: p?.full_name ?? null,
      alias: p?.alias ?? null,
      bio: p?.bio ?? null,
      hide_attendance: p?.hide_attendance ?? false,
      show_alias: p?.show_alias ?? false,
      preferred_level_name: p?.preferred_level_name ?? null,
    },
    health_notes: health.data?.notes ?? null,
    memberships: result(members).map((r) => ({ gym: gymName(r), role: r.role, status: r.status })),
    plans: result(plans).map((r) => ({ gym: gymName(r), plan: (r.membership_plans as { name: string } | null)?.name ?? "Cuota", status: r.status, starts_on: r.starts_on, ends_on: r.ends_on })),
    classes: result(enrollments).map((r) => {
      const c = r.classes as { title: string; starts_at: string } | null;
      return { gym: gymName(r), title: c?.title ?? "Clase", starts_at: c?.starts_at ?? "", status: r.status, intent: r.intent, attended: r.attended };
    }).sort((a, b) => b.starts_at.localeCompare(a.starts_at)),
    records: result(records).map((r) => ({ exercise: (r.exercises as { name: string } | null)?.name ?? "Ejercicio", value: Number(r.value), recorded_on: r.recorded_on })),
    facility_reservations: result(reservations).map((r) => ({ gym: gymName(r), space: (r.facilities as { name: string } | null)?.name ?? "Espacio", starts_at: r.starts_at, ends_at: r.ends_at, status: r.status })),
    events: result(events).map((r) => ({ gym: gymName(r), title: (r.community_events as { title: string } | null)?.title ?? "Evento", intent: r.intent, category: r.category, looking_for_partner: r.looking_for_partner, note: r.note })),
    event_activities: result(activities).map((r) => ({ activity: (r.event_activities as { title: string } | null)?.title ?? "Actividad", intent: r.intent, answer: r.answer, note: r.note })),
  };
}

export const myDataFileName = () => `mis-datos-personales-${new Date().toISOString().slice(0, 10)}.json`;
export const myDataBlob = (data: MyDataExport) => new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
