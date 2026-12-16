// Datos reales del box activo (Supabase, filtrado por RLS + tenant_id).
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Counts, Intent } from "@/lib/access/attendance";
import { daysFromWeekStart, DEFAULT_WEEK_STARTS_ON, type WeekStartsOn } from "@/lib/access/calendar";
export type { WeekStartsOn };
export { DEFAULT_WEEK_STARTS_ON, normalizeWeekStartsOn, weekDayLabels } from "@/lib/access/calendar";

export type GroupFormat = "amrap" | "emom" | "for_time" | "rounds" | "sets";
export interface WodGroup { key: string; format: GroupFormat; minutes?: number | null; rounds?: number | null; title?: string }
export const FORMAT_LABEL: Record<GroupFormat, string> = { amrap: "AMRAP", emom: "EMOM", for_time: "For Time", rounds: "Rondas", sets: "Series" };
export function groupTitle(g: WodGroup) { const parts = [FORMAT_LABEL[g.format]]; if (g.rounds) parts.push(g.format === "for_time" ? `${g.rounds} rondas` : `x${g.rounds}`); if (g.minutes) parts.push(g.format === "for_time" ? `cap ${g.minutes}'` : `${g.minutes}'`); return (g.title ? g.title + " · " : "") + parts.join(" "); }
export interface Phase { key: string; title: string; alternatives: string; alternativeTo?: string; groups?: WodGroup[] }
export interface BoxClass { id: string; tenant_id: string; title: string; coach_name: string | null; coach_id: string | null; phases: Phase[]; starts_at: string; ends_at: string; capacity: number; min_attendees: number; cancel_hours_before: number; status: string; cancelled_reason: string | null; activity_type_id: string | null; session?: ClassSession | null; facility_id?: string | null; notify_wod_at?: string | null; template_id?: string | null }
export interface ClassSession { subtitle?: string; distance_km?: number | null; pace?: string; duration?: string; route_url?: string; focus?: string; equipment?: string; description?: string; published?: boolean }
export interface MyEnrollment { class_id: string; intent: Intent; status: string }
export interface WodItem { id: string; class_id: string; block: string; position: number; exercise_id: string | null; label: string | null; sets: number | null; reps: string | null; percent_rm: number | null; notes: string | null; alternatives: string | null; alternative_to: string | null; group_key?: string | null }
export interface Exercise {
  id: string;
  name: string;
  category: string;
  uses_load: boolean;
  unit: string;
  rm_lift?: string | null;
  description: string | null;
  image_url: string | null;
  /** null = catálogo de plataforma */
  tenant_id: string | null;
  /** IDs de activity_types del box (propios + resueltos desde catálogo). */
  activity_type_ids: string[];
  /** Nombres del catálogo Meowscle (solo ejercicios de plataforma). */
  catalog_activity_names: string[];
  /** Oculto en este box (solo aplica a plataforma). */
  hidden?: boolean;
}

export const EXERCISE_PLACEHOLDER_IMG = "/meowscle-mark.png";

export function exerciseImageUrl(e: Pick<Exercise, "image_url"> | { image_url?: string | null }) {
  return e.image_url?.trim() || EXERCISE_PLACEHOLDER_IMG;
}

export const EMPTY_COUNTS: Counts = { going: 0, maybe: 0, not_going: 0, waitlist: 0 };
const must = <T,>(r: { data: unknown; error: unknown }) => { if (r.error) throw r.error; return r.data as T; };

export function weekRange(offset = 0, weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON) {
  const now = new Date(); const start = new Date(now); start.setHours(0, 0, 0, 0);
  start.setDate(now.getDate() - daysFromWeekStart(now, weekStartsOn) + offset * 7);
  const end = new Date(start); end.setDate(start.getDate() + 7);
  return { from: start, to: end };
}

/** Ventana rodante desde ahora (p. ej. próximas reservas en el inicio). */
export function rollingRange(daysAhead: number) {
  const from = new Date();
  const to = new Date(from.getTime() + daysAhead * 86_400_000);
  return { from, to };
}

async function loadClassesInRange(tenantId: string, from: Date, to: Date) {
  const classes = must<BoxClass[]>(await supabase.from("classes").select("*").eq("tenant_id", tenantId).gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
  const att = must<{ class_id: string; going: number; maybe: number; not_going: number; waitlist: number }[]>(await supabase.rpc("class_attendance", { _tenant: tenantId, _from: from.toISOString(), _to: to.toISOString() }));
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Inicia sesión");
  const mine = must<MyEnrollment[]>(await supabase.from("class_enrollments").select("class_id, intent, status").eq("user_id", u.user.id).in("class_id", classes.map((c) => c.id).concat("00000000-0000-0000-0000-000000000000")));
  const counts: Record<string, Counts> = {}; att.forEach((a) => (counts[a.class_id] = a));
  return { classes, counts, mine: Object.fromEntries(mine.map((m) => [m.class_id, m])) as Record<string, MyEnrollment> };
}

export const classesQuery = (tenantId: string | null, offset = 0, weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON) => queryOptions({
  queryKey: ["classes", tenantId, offset, weekStartsOn], enabled: !!tenantId,
  queryFn: async () => {
    if (!tenantId) throw new Error("Selecciona un box");
    const { from, to } = weekRange(offset, weekStartsOn);
    return loadClassesInRange(tenantId, from, to);
  },
});

/** Clases en los próximos `daysAhead` días (ahora → ahora+N), no semanas calendario. */
export const classesAheadQuery = (tenantId: string | null, daysAhead = 10) => queryOptions({
  queryKey: ["classes", tenantId, "ahead", daysAhead], enabled: !!tenantId,
  queryFn: async () => {
    if (!tenantId) throw new Error("Selecciona un box");
    const { from, to } = rollingRange(daysAhead);
    return loadClassesInRange(tenantId, from, to);
  },
});

export type ClassGuest = { id: string; full_name: string; note: string | null; status: string; attended: boolean | null; created_at: string };

export const classDetailQuery = (classId: string) => queryOptions({
  queryKey: ["class", classId],
  queryFn: async () => {
    const cls = must<BoxClass>(await supabase.from("classes").select("*").eq("id", classId).single());
    const wod = must<WodItem[]>(await supabase.from("wod_items").select("*").eq("class_id", classId).order("block").order("position"));
    const attendees = must<{ user_id: string | null; full_name: string; avatar_url: string | null; intent: Intent; status: string; attended: boolean | null }[]>(await supabase.rpc("class_attendees", { _class: classId }));
    const guests = must<ClassGuest[]>(await supabase.rpc("class_guests_list", { _class: classId }));
    return { cls, wod, attendees, guests };
  },
});

type ExerciseRow = {
  id: string; name: string; category: string; uses_load: boolean; unit: string; rm_lift: string | null;
  description: string | null; image_url: string | null; tenant_id: string | null;
};

/** Catálogo visible en el box: propios + plataforma no ocultos. */
export const exercisesQuery = (tenantId: string | null, opts?: { includeHidden?: boolean }) => queryOptions({
  queryKey: ["exercises", tenantId, opts?.includeHidden ? "all" : "visible"], enabled: !!tenantId,
  queryFn: async () => {
    if (!tenantId) return [];
    const rows = must<ExerciseRow[]>(
      await supabase.from("exercises").select("id, name, category, uses_load, unit, rm_lift, description, image_url, tenant_id")
        .or(`tenant_id.eq.${tenantId},tenant_id.is.null`)
        .order("name"),
    );
    const links = must<{ exercise_id: string; activity_type_id: string }[]>(
      await supabase.from("exercise_activity_types").select("exercise_id, activity_type_id").eq("tenant_id", tenantId),
    );
    const catalogLinks = must<{ exercise_id: string; activity_name: string }[]>(
      await supabase.from("exercise_catalog_activities").select("exercise_id, activity_name"),
    );
    const tenantActs = must<{ id: string; name: string }[]>(
      await supabase.from("activity_types").select("id, name").eq("tenant_id", tenantId),
    );
    const hidden = must<{ exercise_id: string }[]>(
      await supabase.from("tenant_hidden_exercises").select("exercise_id").eq("tenant_id", tenantId),
    );
    const nameToId = new Map(tenantActs.map((a) => [a.name.toLowerCase(), a.id]));
    const hiddenSet = new Set(hidden.map((h) => h.exercise_id));
    const byEx: Record<string, string[]> = {};
    const catalogByEx: Record<string, string[]> = {};
    for (const l of links) (byEx[l.exercise_id] ??= []).push(l.activity_type_id);
    for (const l of catalogLinks) {
      (catalogByEx[l.exercise_id] ??= []).push(l.activity_name);
      const tid = nameToId.get(l.activity_name.toLowerCase());
      if (tid) (byEx[l.exercise_id] ??= []).push(tid);
    }
    for (const id of Object.keys(byEx)) byEx[id] = [...new Set(byEx[id])];
    const mapped = rows.map((e) => ({
      ...e,
      activity_type_ids: byEx[e.id] ?? [],
      catalog_activity_names: catalogByEx[e.id] ?? [],
      hidden: e.tenant_id === null && hiddenSet.has(e.id),
    })) as Exercise[];
    if (opts?.includeHidden) return mapped;
    return mapped.filter((e) => !e.hidden);
  },
});

/** Catálogo global de plataforma (tenant_id null). */
export const platformExercisesQuery = () => queryOptions({
  queryKey: ["platform-exercises"],
  queryFn: async () => {
    const rows = must<ExerciseRow[]>(
      await supabase.from("exercises").select("id, name, category, uses_load, unit, rm_lift, description, image_url, tenant_id")
        .is("tenant_id", null)
        .order("name"),
    );
    const catalogLinks = must<{ exercise_id: string; activity_name: string }[]>(
      await supabase.from("exercise_catalog_activities").select("exercise_id, activity_name"),
    );
    const byEx: Record<string, string[]> = {};
    for (const l of catalogLinks) (byEx[l.exercise_id] ??= []).push(l.activity_name);
    return rows.map((e) => ({
      ...e,
      activity_type_ids: [] as string[],
      catalog_activity_names: byEx[e.id] ?? [],
    })) as Exercise[];
  },
});

/** Sustituye los vínculos ejercicio↔actividad del box (mismo tenant). */
export async function setExerciseActivities(tenantId: string, exerciseId: string, activityTypeIds: string[]) {
  const unique = [...new Set(activityTypeIds)];
  must(await supabase.from("exercise_activity_types").delete().eq("tenant_id", tenantId).eq("exercise_id", exerciseId));
  if (!unique.length) return;
  must(await supabase.from("exercise_activity_types").insert(unique.map((activity_type_id) => ({ tenant_id: tenantId, exercise_id: exerciseId, activity_type_id }))));
}

/** Sustituye vínculos a actividades del catálogo Meowscle (solo plataforma). */
export async function setExerciseCatalogActivities(exerciseId: string, activityNames: string[]) {
  const unique = [...new Set(activityNames.map((n) => n.trim()).filter(Boolean))];
  must(await supabase.from("exercise_catalog_activities").delete().eq("exercise_id", exerciseId));
  if (!unique.length) return;
  must(await supabase.from("exercise_catalog_activities").insert(unique.map((activity_name) => ({ exercise_id: exerciseId, activity_name }))));
}

export async function hidePlatformExercise(tenantId: string, exerciseId: string) {
  must(await supabase.from("tenant_hidden_exercises").upsert({ tenant_id: tenantId, exercise_id: exerciseId }, { onConflict: "tenant_id,exercise_id" }));
}

export async function unhidePlatformExercise(tenantId: string, exerciseId: string) {
  must(await supabase.from("tenant_hidden_exercises").delete().eq("tenant_id", tenantId).eq("exercise_id", exerciseId));
}

export const settingsQuery = (tenantId: string | null) => queryOptions({
  queryKey: ["settings", tenantId], enabled: !!tenantId,
  staleTime: 5 * 60_000,
  queryFn: async () => tenantId ? (await supabase.from("tenant_settings").select("*").eq("tenant_id", tenantId).maybeSingle()).data ?? { rounding_kg: 2.5, default_cancel_hours: 4, default_min_attendees: 3, facilities_enabled: false, photo_finish_enabled: true, plan_prices_visible: true, week_starts_on: DEFAULT_WEEK_STARTS_ON, coach_permissions: null } : null,
});

export const myRmsQuery = () => queryOptions({
  queryKey: ["rms"],
  queryFn: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw new Error("Inicia sesión");
    const rows = must<{ exercise_id: string; value: number }[]>(await supabase.from("personal_records").select("exercise_id, value").eq("user_id", data.user.id).not("exercise_id", "is", null));
    return Object.fromEntries(rows.map((r) => [r.exercise_id, Number(r.value)])) as Record<string, number>;
  },
});

/** Marcas de un socio (staff del mismo box vía RLS). */
export const memberRmsQuery = (userId: string | undefined, enabled = true) => queryOptions({
  queryKey: ["rms", "member", userId],
  enabled: !!userId && enabled,
  queryFn: async () => {
    const rows = must<{ exercise_id: string; value: number }[]>(await supabase.from("personal_records").select("exercise_id, value").eq("user_id", userId!).not("exercise_id", "is", null));
    return Object.fromEntries(rows.map((r) => [r.exercise_id, Number(r.value)])) as Record<string, number>;
  },
});

export const templatesQuery = (tenantId: string | null) => queryOptions({
  queryKey: ["templates", tenantId], enabled: !!tenantId,
  queryFn: async () => tenantId ? must<{ id: string; title: string; weekday: number; start_time: string; duration_min: number; coach_name: string | null; coach_id: string | null; activity_type_id: string | null; facility_id: string | null; capacity: number; min_attendees: number; cancel_hours_before: number; active: boolean }[]>(
    await supabase.from("class_templates").select("*").eq("tenant_id", tenantId).order("weekday").order("start_time")) : [],
});

export async function bookClass(classId: string, intent: Intent) { return must<string>(await supabase.rpc("book_class", { _class: classId, _intent: intent })); }
export async function leaveClass(classId: string) { must(await supabase.rpc("leave_class", { _class: classId })); }
export async function saveRm(exerciseId: string, value: number | null, tenantId?: string | null) {
  if (value !== null && (!Number.isFinite(value) || value <= 0)) throw new Error("La marca debe ser mayor que cero");
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error("Inicia sesión");
  if (value === null) { must(await supabase.from("personal_records").delete().eq("user_id", u.user.id).eq("exercise_id", exerciseId)); return; }
  must(await supabase.from("personal_records").upsert({
    user_id: u.user.id,
    exercise_id: exerciseId,
    value,
    weight_kg: value,
    lift: null,
    tenant_id: tenantId ?? null,
    recorded_on: new Date().toISOString().slice(0, 10),
  }, { onConflict: "user_id,exercise_id" }));
}
export const monthClassesQuery = (tenant: string | null, year: number, month: number, weekStartsOn: WeekStartsOn = DEFAULT_WEEK_STARTS_ON) => queryOptions({ queryKey: ["classes", tenant, "month", year, month, weekStartsOn], enabled: !!tenant, queryFn: async () => {
  if (!tenant) return { classes: [] as BoxClass[], counts: {} as Record<string, Counts>, mine: {} as Record<string, MyEnrollment> };
  const from = new Date(year, month, 1); from.setDate(from.getDate() - daysFromWeekStart(from, weekStartsOn));
  const to = new Date(year, month + 1, 1); to.setDate(to.getDate() + ((7 - daysFromWeekStart(to, weekStartsOn)) % 7));
  const classes = must<BoxClass[]>(await supabase.from("classes").select("*").eq("tenant_id", tenant).gte("starts_at", from.toISOString()).lt("starts_at", to.toISOString()).order("starts_at"));
  const att = must<(Counts & { class_id: string })[]>(await supabase.rpc("class_attendance", { _tenant: tenant, _from: from.toISOString(), _to: to.toISOString() }));
  const { data } = await supabase.auth.getUser(); if (!data.user) throw new Error("Inicia sesión");
  const mine = must<MyEnrollment[]>(await supabase.from("class_enrollments").select("class_id,intent,status").eq("tenant_id", tenant).eq("user_id", data.user.id).in("class_id", classes.map(c => c.id).concat("00000000-0000-0000-0000-000000000000")));
  return { classes, counts: Object.fromEntries(att.map(a => [a.class_id,a])), mine: Object.fromEntries(mine.map(m => [m.class_id,m])) };
} });
export const WEEKDAYS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];
export const BLOCKS: Record<string, string> = { warmup: "Calentamiento", strength: "Fuerza", metcon: "Metcon", accessory: "Accesorios" };

/** Removes a class with its bookings and workout. The database decides who may; a refused delete removes nothing. */
export async function deleteClass(id: string) {
  const rows = must<{ id: string }[]>(await supabase.from("classes").delete().eq("id", id).select("id"));
  if (!rows?.length) throw new Error("No tienes permiso para eliminar esta clase");
}
export async function updateClass(id: string, values: { title?: string; status?: string; cancelled_reason?: string | null; coach_id?: string | null; coach_name?: string | null; facility_id?: string | null; starts_at?: string; ends_at?: string; capacity?: number; min_attendees?: number; cancel_hours_before?: number; session?: ClassSession }) { must(await supabase.from("classes").update(values as never).eq("id", id)); }
export async function updatePhases(id: string, phases: Phase[]) { must(await supabase.from("classes").update({ phases: JSON.parse(JSON.stringify(phases)) }).eq("id", id)); }
export async function deletePhase(id: string, key: string, phases: Phase[]) { must(await supabase.rpc("delete_class_phase", { _class: id, _key: key })); }
export async function deleteWod(id: string) { must(await supabase.from("wod_items").delete().eq("id", id)); }
export async function addWod(tenant: string, classId: string, f: Partial<WodItem>, position: number) {
  if (!f.exercise_id && !f.label?.trim()) throw new Error("Elige o escribe un ejercicio");
  return must(await supabase.from("wod_items").insert({ tenant_id: tenant, class_id: classId, block: f.block ?? "strength", position, exercise_id: f.exercise_id ?? null, label: f.label?.trim() ?? null, sets: f.sets ?? null, reps: f.reps ?? null, percent_rm: f.percent_rm ?? null, notes: f.notes ?? null, alternative_to: f.alternative_to ?? null, group_key: f.group_key ?? null }).select("id").single()) as { id: string };
}
export async function addAttendee(classId: string, uid: string) { return must<string>(await supabase.rpc("add_class_attendee", { _class: classId, _user: uid })); }
export async function addClassGuest(classId: string, name: string, note: string) { return must<string>(await supabase.rpc("add_class_guest", { _class: classId, _name: name, _note: note })); }
export async function removeClassGuest(id: string) { must(await supabase.rpc("remove_class_guest", { _id: id })); }
export async function markAttendee(classId: string, uid: string, attended: boolean) { must(await supabase.from("class_enrollments").update({ attended }).eq("class_id", classId).eq("user_id", uid)); }
export const myProfileQuery = (uid: string | undefined) => queryOptions({ queryKey: ["profile", uid], enabled: !!uid, queryFn: async () => uid ? must<{ full_name: string | null; alias: string | null; avatar_url: string | null; bio: string | null; hide_attendance: boolean; show_alias: boolean; preferred_level_name: string | null }>(await supabase.from("profiles").select("full_name,alias,avatar_url,bio,hide_attendance,show_alias,preferred_level_name").eq("id", uid).single()) : null });
export async function setShowAlias(uid: string, show: boolean) { must(await supabase.from("profiles").update({ show_alias: show } as never).eq("id", uid)); }
export async function setAttendancePrivacy(uid: string, hidden: boolean) { must(await supabase.from("profiles").update({ hide_attendance: hidden }).eq("id", uid)); }

export async function deleteGroupItems(classId: string, groupKey: string) { must(await supabase.from("wod_items").delete().eq("class_id", classId).eq("group_key", groupKey)); }

/** Copia/pega la programación (fases, bloques, ejercicios y pesos por nivel) entre clases. */
const CLIP = "boxflow-class-clipboard";
type ClipItem = Omit<WodItem, "id" | "class_id"> & { ref: string; levels: { level_id: string; load_kg: number | null; percent_rm: number | null; reps: string | null; notes: string | null }[] };
type ClassClip = { phases: Phase[]; items: ClipItem[] };
export function hasClassClipboard() { try { return !!localStorage.getItem(CLIP); } catch { return false; } }
export function clipboardTitle() { try { return (JSON.parse(localStorage.getItem(CLIP) ?? "null") as { title?: string } | null)?.title ?? null; } catch { return null; } }

async function buildClassClip(classId: string, phases: Phase[], wod: WodItem[]): Promise<ClassClip> {
  const lv = wod.length ? must<{ wod_item_id: string; level_id: string; load_kg: number | null; percent_rm: number | null; reps: string | null; notes: string | null }[]>(await supabase.from("wod_item_levels").select("wod_item_id,level_id,load_kg,percent_rm,reps,notes").in("wod_item_id", wod.map(w => w.id))) : [];
  const items: ClipItem[] = wod.map(({ id, class_id: _c, ...rest }) => ({ ...rest, ref: id, levels: lv.filter(l => l.wod_item_id === id).map(({ wod_item_id: _w, ...l }) => l) }));
  return { phases, items };
}

async function applyClipToClass(tenant: string, classId: string, clip: ClassClip) {
  must(await supabase.from("wod_items").delete().eq("class_id", classId));
  await updatePhases(classId, clip.phases);
  const ids = new Map<string, string>();
  const ordered = [...clip.items.filter(i => !i.alternative_to), ...clip.items.filter(i => i.alternative_to)];
  for (const it of ordered) {
    const row = must<{ id: string }>(await supabase.from("wod_items").insert({ tenant_id: tenant, class_id: classId, block: it.block, position: it.position, exercise_id: it.exercise_id, label: it.label, sets: it.sets, reps: it.reps, percent_rm: it.percent_rm, notes: it.notes, alternatives: it.alternatives, alternative_to: it.alternative_to ? ids.get(it.alternative_to) ?? null : null, group_key: it.group_key ?? null }).select("id").single());
    ids.set(it.ref, row.id);
    if (it.levels.length) must(await supabase.from("wod_item_levels").insert(it.levels.map(l => ({ ...l, tenant_id: tenant, wod_item_id: row.id }))));
  }
}

/** Local civil day bounds for a class start (same convention as calendar dateKey). */
function localDayBounds(iso: string) {
  const d = new Date(iso);
  const start = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return { start: start.toISOString(), end: end.toISOString() };
}

export async function countSameActivityDayPeers(source: Pick<BoxClass, "id" | "tenant_id" | "activity_type_id" | "starts_at">): Promise<number> {
  if (!source.activity_type_id) return 0;
  const { start, end } = localDayBounds(source.starts_at);
  const rows = must<{ id: string }[] | null>(await supabase.from("classes").select("id").eq("tenant_id", source.tenant_id).eq("activity_type_id", source.activity_type_id).neq("id", source.id).neq("status", "cancelled").gte("starts_at", start).lt("starts_at", end));
  return rows?.length ?? 0;
}

/** Applies title/coach/session/WOD from source to other same-activity classes on the same local day (keeps each target's time). */
export async function applyClassContentToSameActivityDay(source: BoxClass, wod: WodItem[]): Promise<number> {
  if (!source.activity_type_id) throw new Error("Esta clase no tiene actividad");
  const { start, end } = localDayBounds(source.starts_at);
  const peers = must<{ id: string }[] | null>(await supabase.from("classes").select("id").eq("tenant_id", source.tenant_id).eq("activity_type_id", source.activity_type_id).neq("id", source.id).neq("status", "cancelled").gte("starts_at", start).lt("starts_at", end));
  if (!peers?.length) return 0;
  const clip = await buildClassClip(source.id, source.phases ?? [], wod);
  let n = 0;
  for (const p of peers) {
    await updateClass(p.id, {
      title: source.title,
      coach_id: source.coach_id,
      coach_name: source.coach_name,
      session: source.session ?? {},
    });
    await applyClipToClass(source.tenant_id, p.id, clip);
    n++;
  }
  return n;
}

export async function copyClassSetup(classId: string, title: string, phases: Phase[], wod: WodItem[]) {
  const clip = await buildClassClip(classId, phases, wod);
  localStorage.setItem(CLIP, JSON.stringify({ from: classId, title, ...clip }));
}
export async function pasteClassSetup(tenant: string, classId: string) {
  const clip = JSON.parse(localStorage.getItem(CLIP) ?? "null") as ClassClip | null;
  if (!clip?.phases || !clip.items) throw new Error("No hay ninguna clase copiada");
  await applyClipToClass(tenant, classId, clip);
}

export async function reorderWod(ids: string[]) { for (const [i, id] of ids.entries()) must(await supabase.from("wod_items").update({ position: i }).eq("id", id)); }
