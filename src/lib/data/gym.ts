import { mergePlans } from "@/lib/access/membership";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";
import type { MembershipPlan } from "@/lib/domain/types";
import type { UsageRow } from "@/lib/access/usage";
import type { GymMetrics } from "@/lib/access/gym-metrics";

export type GymEvent = Database["public"]["Tables"]["gym_events"]["Row"];
export const result = <T,>(r: { data: T | null; error: unknown }): T => { if (r.error) throw r.error; if (r.data === null) throw new Error("No se encontraron datos"); return r.data; };
export const assertOk = (r: { error: unknown }) => { if (r.error) throw r.error; };
export const coachesQuery = (tenant: string | null) => queryOptions({ queryKey: ["coaches", tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.rpc("box_coaches", { _tenant: tenant })) : [] });
export const coachProfileQuery = (id: string | null) => queryOptions({ queryKey: ["coach-profile", id], enabled: !!id, queryFn: async (): Promise<{ full_name: string | null; avatar_url: string | null; bio: string | null } | null> => { if (!id) return null; const r = await supabase.from("profiles").select("full_name,avatar_url,bio").eq("id", id).maybeSingle(); if (r.error) throw r.error; return r.data; } });
export async function saveProfile(id: string, values: { full_name: string | null; alias: string | null; avatar_url: string | null; bio: string | null }) { assertOk(await supabase.from("profiles").update(values).eq("id", id)); }
export const eventsQuery = (tenant: string | null) => queryOptions({ queryKey: ["gym-events", tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.from("gym_events").select("*").eq("tenant_id", tenant).order("starts_at")) : [] });
export const plansQuery = (tenant: string | null) => queryOptions({ queryKey: ["plans", tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.from("membership_plans").select("*").eq("tenant_id", tenant).order("name")) : [] });
export const activitiesQuery = (tenant: string | null) => queryOptions({ queryKey: ["activities", tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.from("activity_types").select("*").eq("tenant_id", tenant)) : [] });
export const myPlanQuery = (tenant: string | null, user: string | undefined) => queryOptions({
  queryKey: ["my-plan", tenant, user], enabled: !!tenant && !!user,
  queryFn: async () => {
    if (!tenant || !user) return null;
    const day = new Date().toLocaleDateString("sv-SE");
    const rows = result(await supabase.from("user_memberships").select("*, membership_plans(*)").eq("tenant_id", tenant).eq("user_id", user).eq("status", "active").lte("starts_on", day).or(`ends_on.is.null,ends_on.gte.${day}`).order("starts_on", { ascending: false }).order("created_at", { ascending: false }));
    const plans = rows.flatMap(r => r.membership_plans ? [r.membership_plans] : []);
    if (!plans.length) return null;
    const parsed = plans.map(plan => ({ ...plan, facility_windows: Array.isArray(plan.facility_windows) ? plan.facility_windows.flatMap(w => {
      if (!w || typeof w !== "object" || Array.isArray(w) || typeof w["weekday"] !== "number" || typeof w["from"] !== "string" || typeof w["to"] !== "string") return [];
      return [{weekday:w["weekday"],from:w["from"],to:w["to"]}];
    }) : [] }));
    const plan = mergePlans(parsed)!;
    const usage = plan.trial_class_limit === null ? null : result(await supabase.rpc("my_trial_usage", { _tenant: tenant }))[0];
    return { ...plan, trial_used: usage?.used ?? 0, trial_class_ids: usage?.class_ids ?? [] } satisfies MembershipPlan;
  },
});
export const tenantLinksQuery = () => queryOptions({ queryKey: ["tenant-links"], queryFn: async () => result(await supabase.from("tenants").select("id,name,city,slug,tenant_invites(code)").order("name")) });
export async function saveEvent(tenant: string, f: { title: string; description: string; starts_at: string; ends_at: string; kind: string; blocks_classes: boolean; open_plan_ids: string[] }) { assertOk(await supabase.from("gym_events").insert({ ...f, title: f.title.trim(), tenant_id: tenant, starts_at: new Date(f.starts_at).toISOString(), ends_at: new Date(f.ends_at).toISOString() })); }
export async function deleteEvent(id: string) { assertOk(await supabase.from("gym_events").delete().eq("id", id)); }
export async function savePlan(tenant: string, id: string | null, plan: Omit<Database["public"]["Tables"]["membership_plans"]["Insert"], "tenant_id">) {
  if (id) assertOk(await supabase.from("membership_plans").update(plan).eq("id", id).eq("tenant_id", tenant));
  else assertOk(await supabase.from("membership_plans").insert({ ...plan, tenant_id: tenant }));
}
export async function deletePlan(id: string) { assertOk(await supabase.from("membership_plans").delete().eq("id", id)); }
export const membersQuery = (tenant: string | null) => queryOptions({ queryKey: ["members", tenant], enabled: !!tenant, queryFn: async () => {
  if (!tenant) return { members: [], requests: [], invites: [], profiles: [], memberships: [] };
  const members = result(await supabase.from("tenant_members").select("id,user_id,role,status,status_note,custom_role_id").eq("tenant_id", tenant));
  const requests = result(await supabase.from("tenant_join_requests").select("id,user_id,role,created_at").eq("tenant_id", tenant).eq("status", "pending"));
  const invites = result(await supabase.from("tenant_invites").select("id,code,requires_approval,uses,membership_plan_id").eq("tenant_id", tenant));
  const ids = [...members.map(m => m.user_id), ...requests.map(r => r.user_id)];
  const profiles = ids.length ? result(await supabase.from("profiles").select("id,full_name,avatar_url,preferred_level_name").in("id", ids)) : [];
  const memberships = result(await supabase.from("user_memberships").select("*").eq("tenant_id", tenant).order("starts_on", { ascending: false }).order("created_at", { ascending: false }));
  return { members, requests, invites, profiles, memberships };
} });
export async function addMembership(tenant: string, user: string, plan: string) {
  assertOk(await supabase.from("user_memberships").insert({ tenant_id: tenant, user_id: user, plan_id: plan, starts_on: new Date().toLocaleDateString("sv-SE"), ends_on: null, status: "active" }));
}
export async function endMembership(tenant: string, id: string) { assertOk(await supabase.from("user_memberships").update({ status: "inactive" }).eq("id", id).eq("tenant_id", tenant)); }
export async function assignPlan(tenant: string, user: string, plan: string, existing?: string) {
  if (plan === "none") { if (existing) assertOk(await supabase.from("user_memberships").update({ status: "inactive" }).eq("id", existing).eq("tenant_id", tenant)); return; }
  const value = { tenant_id: tenant, user_id: user, plan_id: plan, starts_on: new Date().toLocaleDateString("sv-SE"), ends_on: null, status: "active" };
  if (existing) assertOk(await supabase.from("user_memberships").update(value).eq("id", existing));
  else assertOk(await supabase.from("user_memberships").insert(value));
}
export async function changeMemberRole(tenant: string, id: string, role: "athlete" | "coach" | "admin") { assertOk(await supabase.from("tenant_members").update({ role }).eq("tenant_id", tenant).eq("id", id)); }
export async function setInvitePlan(tenant: string, invite: string, plan: string) { assertOk(await supabase.from("tenant_invites").update({ membership_plan_id: plan === "none" ? null : plan }).eq("tenant_id", tenant).eq("id", invite)); }

export const invitesQuery = (tenant: string | null) => queryOptions({ queryKey: ["invites", tenant], enabled: !!tenant, queryFn: async () => tenant ? result(await supabase.from("tenant_invites").select("*").eq("tenant_id", tenant).order("created_at", { ascending: false })) : [] });
export async function saveInvite(tenant: string, id: string | null, values: { code: string; membership_plan_id: string | null; requires_approval: boolean; max_uses: number | null; expires_at: string | null }) {
  if (id) assertOk(await supabase.from("tenant_invites").update(values).eq("tenant_id", tenant).eq("id", id));
  else assertOk(await supabase.from("tenant_invites").insert({ ...values, tenant_id: tenant, role: "athlete" }));
}
export async function deleteInvite(tenant: string, id: string) {
  const r = await supabase.from("tenant_invites").delete().eq("tenant_id", tenant).eq("id", id).select("id");
  if (r.error) throw r.error;
  if (!r.data?.length) throw new Error("No se pudo borrar el código");
}
export async function setMemberStatus(tenant: string, id: string, status: "active" | "suspended", note: string | null) { assertOk(await supabase.from("tenant_members").update({ status, status_note: note }).eq("tenant_id", tenant).eq("id", id)); }
export async function removeMember(tenant: string, id: string) { assertOk(await supabase.from("tenant_members").delete().eq("tenant_id", tenant).eq("id", id)); }

/** Clases de un socio en un rango, para su cupo y su historial. RLS: uno mismo o el equipo del gimnasio. */
export const classUsageQuery = (tenant: string | null, user: string | undefined, from: string, to: string, enabled = true) => queryOptions({
  queryKey: ["classes", tenant, "usage", user, from, to], enabled: enabled && !!tenant && !!user,
  queryFn: async (): Promise<UsageRow[]> => {
    if (!tenant || !user) return [];
    const rows = result(await supabase.from("class_enrollments").select("class_id,status,intent,attended,classes!inner(title,starts_at,status)").eq("tenant_id", tenant).eq("user_id", user).gte("classes.starts_at", from).lt("classes.starts_at", to));
    return rows.map(r => ({ class_id: r.class_id, status: r.status, intent: r.intent, attended: r.attended, title: r.classes.title, starts_at: r.classes.starts_at, class_status: r.classes.status })).sort((a, b) => b.starts_at.localeCompare(a.starts_at));
  },
});
/** Nota médica propia o de un socio del gimnasio (solo la lee el equipo). */
export const healthNoteQuery = (user: string | undefined) => queryOptions({ queryKey: ["health-note", user], enabled: !!user, queryFn: async () => { if (!user) return ""; const r = await supabase.from("member_health_notes").select("notes").eq("user_id", user).maybeSingle(); if (r.error) throw r.error; return r.data?.notes ?? ""; } });
export const healthNotesQuery = (users: string[], enabled: boolean) => queryOptions({ queryKey: ["health-notes", [...users].sort().join(",")], enabled: enabled && users.length > 0, queryFn: async () => Object.fromEntries(result(await supabase.from("member_health_notes").select("user_id,notes").in("user_id", users)).map(r => [r.user_id, r.notes])) as Record<string, string> });
export async function saveHealthNote(user: string, notes: string) {
  const text = notes.trim();
  if (text.length > 500) throw new Error("Máximo 500 caracteres");
  if (!text) assertOk(await supabase.from("member_health_notes").delete().eq("user_id", user));
  else assertOk(await supabase.from("member_health_notes").upsert({ user_id: user, notes: text }));
}

/** Métricas mensuales del gimnasio (RPC `gym_metrics`, exige «Ver métricas y marcas»). `month` es «2026-12». */
export const gymMetricsQuery = (tenant: string | null, month: string, enabled: boolean) => queryOptions({
  queryKey: ["gym-metrics", tenant, month], enabled: enabled && !!tenant, staleTime: 60_000,
  queryFn: async (): Promise<GymMetrics | null> => {
    if (!tenant) return null;
    const r = await supabase.rpc("gym_metrics", { _tenant: tenant, _month: `${month}-01` });
    if (r.error) throw new Error(r.error.message || "No se pudieron cargar las métricas");
    return r.data as unknown as GymMetrics;
  },
});
