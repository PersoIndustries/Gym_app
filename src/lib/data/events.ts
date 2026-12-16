import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import { assertOk, result } from "./gym";
import type { EventIntent, ProposalInput } from "@/lib/access/events";

export type CommunityEvent = Database["public"]["Tables"]["community_events"]["Row"];
export type EventInput = Pick<CommunityEvent, "title" | "description" | "location" | "url" | "kind" | "format" | "scope" | "origin" | "starts_at" | "ends_at" | "price_cents" | "capacity" | "categories" | "activity_type_ids" | "allowed_plan_ids">;
/** Eventos de comunidad publicados (público) + internos de mi box. */
export const calendarEventsQuery = (tenant: string | null) => queryOptions({
  queryKey: ["community-events", tenant],
  queryFn: async () => {
    let q = supabase.from("community_events").select("*").order("starts_at");
    q = tenant ? q.or(`and(scope.eq.community,status.eq.published),tenant_id.eq.${tenant}`) : q.eq("scope", "community").eq("status", "published");
    return result(await q.limit(500));
  },
});
/** Todos los eventos (también ocultos y privados de gimnasios) para la consola de plataforma. */
export const platformEventsQuery = () => queryOptions({ queryKey: ["community-events", "platform"], queryFn: async () => result(await supabase.from("community_events").select("*, tenants(name)").order("starts_at", { ascending: false }).limit(1000)) });
/** Pendientes de la consola: eventos por revisar, propuestas externas y autorías. */
export const eventInboxQuery = (enabled: boolean) => queryOptions({ queryKey: ["community-events", "inbox"], enabled, queryFn: async () => result(await supabase.rpc("platform_event_inbox"))[0] ?? { review: 0, proposals: 0, claims: 0 } });
export type EventProposal = Database["public"]["Tables"]["event_proposals"]["Row"];
export const proposalsQuery = () => queryOptions({ queryKey: ["community-events", "proposals"], queryFn: async () => result(await supabase.from("event_proposals").select("*").order("created_at", { ascending: false }).limit(500)) });
/** Propuesta pública de un organizador sin cuenta; la valida y guarda la base de datos. */
export async function submitProposal(p: ProposalInput) {
  assertOk(await supabase.rpc("submit_event_proposal", { _title: p.title, _kind: p.kind, _format: p.format, _starts: new Date(p.starts_at).toISOString(), _ends: new Date(p.ends_at).toISOString(), _location: p.location, _url: p.url, _description: p.description, _organization: p.organization, _contact_name: p.contact_name, _contact_email: p.contact_email, _contact_phone: p.contact_phone }));
}
export type ProposalPublishPatch = {
  title: string;
  kind: string;
  format: string;
  starts_at: string;
  ends_at: string;
  location: string;
  url: string;
  description: string;
  notify: boolean;
};

/** Aprobar/rechazar propuesta. Al aprobar se pueden editar campos del evento y elegir si avisar. */
export async function reviewProposal(id: string, approve: boolean, note: string | null, patch?: ProposalPublishPatch) {
  assertOk(await supabase.rpc("review_event_proposal", {
    _proposal: id,
    _approve: approve,
    ...(note ? { _note: note } : {}),
    ...(approve && patch
      ? {
          _notify: patch.notify,
          _title: patch.title,
          _kind: patch.kind,
          _format: patch.format,
          _starts: new Date(patch.starts_at).toISOString(),
          _ends: new Date(patch.ends_at).toISOString(),
          _location: patch.location,
          _url: patch.url,
          _description: patch.description,
        }
      : {}),
  }));
}
export async function deleteProposal(id: string) { assertOk(await supabase.from("event_proposals").delete().eq("id", id)); }
export const eventQuery = (id: string) => queryOptions({ queryKey: ["community-event", id], queryFn: async () => { const r = await supabase.from("community_events").select("*, tenants(name)").eq("id", id).maybeSingle(); if (r.error) throw r.error; return r.data; } });
export const eventAttendeesQuery = (event: string, tenant: string | null) => queryOptions({ queryKey: ["event-attendees", event, tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.rpc("event_attendees", { _event: event, _tenant: tenant })) : [] });
/** Total de personas que van, de todos los gimnasios y sin nombres. */
/** Shared-link read: visitors without a session cannot read gym names, so it asks only for the published community event itself. */
export const publicEventQuery = (id: string) => queryOptions({ queryKey: ["community-event", "public", id], queryFn: async () => { const r = await supabase.from("community_events").select("*").eq("id", id).eq("scope", "community").eq("status", "published").maybeSingle(); if (r.error) throw r.error; return r.data; } });
export const eventGoingCountQuery = (event: string) => queryOptions({ queryKey: ["event-going", event], queryFn: async () => { const r = await supabase.rpc("event_going_count", { _event: event }); if (r.error) throw r.error; return r.data ?? 0; } });
export const myParticipationQuery = (event: string, user: string | undefined, tenant: string | null) => queryOptions({ queryKey: ["event-me", event, user, tenant], enabled: !!user && !!tenant, queryFn: async () => (await supabase.from("event_participants").select("*").eq("event_id", event).eq("user_id", user!).eq("tenant_id", tenant!).maybeSingle()).data });

export async function saveEvent(tenant: string | null, id: string | null, e: EventInput, notify?: boolean) {
  if (!e.title.trim()) throw new Error("Escribe un título");
  if (new Date(e.ends_at) < new Date(e.starts_at)) throw new Error("La fecha de fin es anterior al inicio");
  const row = { ...e, ...(notify === undefined ? {} : { notify_on_publish: notify }), ...(id ? {} : { tenant_id: tenant }) };
  if (id) assertOk(await supabase.from("community_events").update(row as never).eq("id", id));
  else assertOk(await supabase.from("community_events").insert(row as never));
}
export async function deleteEvent(id: string) { assertOk(await supabase.from("community_events").delete().eq("id", id)); }
export async function moderateEvent(id: string, patch: { status?: string; featured?: boolean; review_note?: string | null; notify_on_publish?: boolean }) {
  assertOk(await supabase.from("community_events").update(patch as never).eq("id", id));
}
export async function setParticipation(event: string, tenant: string, user: string, p: { intent: EventIntent; looking_for_partner: boolean; category: string | null; note: string | null }) {
  assertOk(await supabase.from("event_participants").upsert({ event_id: event, tenant_id: tenant, user_id: user, ...p }, { onConflict: "event_id,user_id,tenant_id" }));
}
export async function clearParticipation(event: string, tenant: string, user: string) { assertOk(await supabase.from("event_participants").delete().eq("event_id", event).eq("tenant_id", tenant).eq("user_id", user)); }
/** Eventos a los que el socio se ha apuntado (voy / me interesa) en su box. */
export const myEventsQuery = (user: string | undefined, tenant: string | null) => queryOptions({ queryKey: ["my-events", user, tenant], enabled: !!user && !!tenant, queryFn: async () => result(await supabase.from("event_participants").select("intent, looking_for_partner, category, note, community_events(*)").eq("user_id", user!).eq("tenant_id", tenant!).neq("intent", "not_going")) });

// ---- Actividades dentro de un evento (oficiales o de un gimnasio) ----
export type EventActivity = Database["public"]["Tables"]["event_activities"]["Row"];
export type ActivityInput = Pick<EventActivity, "title" | "description" | "location" | "links" | "starts_at" | "ends_at" | "show_participants" | "allow_partner" | "question">;
const actKey = (event: string) => ["event-activities", event] as const;
export const eventActivitiesQuery = (event: string) => queryOptions({ queryKey: [...actKey(event), "list"], queryFn: async () => result(await supabase.from("event_activities").select("*, tenants(name)").eq("event_id", event).order("starts_at")) });
/** Recuento global y lo que puedo hacer con cada actividad; lo decide la base de datos. */
export const eventActivityInfoQuery = (event: string) => queryOptions({ queryKey: [...actKey(event), "info"], queryFn: async () => result(await supabase.rpc("event_activity_info", { _event: event })) });
export const eventActivityRightsQuery = (event: string, tenant: string | null) => queryOptions({ queryKey: [...actKey(event), "rights", tenant], queryFn: async () => { const r = result(await supabase.rpc("event_activity_rights", tenant ? { _event: event, _tenant: tenant } : { _event: event, _tenant: null as unknown as string })); return r[0] ?? { official: false, gym: false }; } });
export const myActivityAnswersQuery = (event: string, user: string | undefined) => queryOptions({ queryKey: [...actKey(event), "mine", user], enabled: !!user, queryFn: async () => result(await supabase.from("event_activity_participants").select("*, event_activities!inner(event_id)").eq("user_id", user!).eq("event_activities.event_id", event)) });
/** Quién va de mi gimnasio a una actividad (nunca nombres de otros gimnasios). */
export const activityAttendeesQuery = (event: string, activity: string, tenant: string | null, enabled: boolean) => queryOptions({ queryKey: [...actKey(event), "people", activity, tenant], enabled: enabled && !!tenant, queryFn: async () => tenant ? result(await supabase.rpc("activity_attendees", { _activity: activity, _tenant: tenant })) : [] });
/** Para el organizador: gimnasio, título y horario de las actividades de gimnasios. */
export const eventGymActivitiesQuery = (event: string, enabled: boolean) => queryOptions({ queryKey: [...actKey(event), "gyms"], enabled, queryFn: async () => result(await supabase.rpc("event_gym_activities", { _event: event })) });
/** Respuestas a la pregunta para quien gestiona la actividad (vacío si no puede). */
export const activityAnswersQuery = (event: string, activity: string, enabled: boolean) => queryOptions({ queryKey: [...actKey(event), "answers", activity], enabled, queryFn: async () => result(await supabase.rpc("activity_answers", { _activity: activity })) });
export const activityManagersQuery = (event: string) => queryOptions({ queryKey: [...actKey(event), "responsibles"], queryFn: async () => result(await supabase.rpc("activity_managers", { _event: event })) });
export const activityManagerOptionsQuery = (event: string, activity: string, enabled: boolean) => queryOptions({ queryKey: [...actKey(event), "managers", activity], enabled, queryFn: async () => result(await supabase.rpc("activity_manager_options", { _activity: activity })) });

export async function saveActivity(event: string, tenant: string | null, id: string | null, a: ActivityInput) {
  if (!a.title.trim()) throw new Error("Escribe un título");
  if (a.ends_at && new Date(a.ends_at) < new Date(a.starts_at)) throw new Error("La hora de fin es anterior al inicio");
  if (id) assertOk(await supabase.from("event_activities").update(a).eq("id", id));
  else assertOk(await supabase.from("event_activities").insert({ ...a, event_id: event, tenant_id: tenant }));
}
export async function deleteActivity(id: string) { assertOk(await supabase.from("event_activities").delete().eq("id", id)); }
export async function setActivityAnswer(activity: string, tenant: string, user: string, p: { intent: "going" | "not_going"; looking_for_partner: boolean; note: string | null; answer: string | null }) {
  assertOk(await supabase.from("event_activity_participants").upsert({ activity_id: activity, tenant_id: tenant, user_id: user, ...p }, { onConflict: "activity_id,user_id" }));
}
export async function setActivityManager(activity: string, user: string, on: boolean) {
  if (on) assertOk(await supabase.from("event_activity_managers").insert({ activity_id: activity, user_id: user }));
  else assertOk(await supabase.from("event_activity_managers").delete().eq("activity_id", activity).eq("user_id", user));
}
