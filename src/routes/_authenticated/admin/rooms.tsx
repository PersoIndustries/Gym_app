import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, AlertTriangle, Pencil, Trash2, Check, X } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ActivityMark } from "@/components/ActivityMark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth/session";
import { EMPTY_COUNTS, classesQuery, normalizeWeekStartsOn, settingsQuery, weekRange } from "@/lib/data/box";
import { facilitiesQuery } from "@/lib/data/facilities";
import { activitiesQuery, coachesQuery } from "@/lib/data/gym";
import { coachLabel } from "@/lib/access/coach";
import { occupied } from "@/lib/access/attendance";
import { conflicts } from "@/lib/access/rooms";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/rooms")({ head: pageHead("Salas", "Calendario de salas del box para profesores y administración."), component: Rooms });

const START_H = 6, END_H = 23, PX = 56; // px por hora
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");

function Rooms() {
  const { tenantId, can } = useSession();
  const qc = useQueryClient();
  const canManage = can("rooms.manage");
  const canView = can("rooms.view") || canManage;
  const [tab, setTab] = useState<"config" | "schedule">(canManage ? "config" : "schedule");
  const [day, setDay] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [coach, setCoach] = useState("all");
  const [name, setName] = useState("");
  const [activityQ, setActivityQ] = useState("");
  const [editingRoomId, setEditingRoomId] = useState<string | null>(null);
  const [editingRoomName, setEditingRoomName] = useState("");
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const weekStartsOn = normalizeWeekStartsOn(settings?.week_starts_on);
  const offset = Math.floor((day.getTime() - weekRange(0, weekStartsOn).from.getTime()) / (7 * 864e5));
  const { data } = useQuery(classesQuery(tenantId, offset, weekStartsOn));
  const { data: facilities = [] } = useQuery(facilitiesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const rooms = facilities.filter(f => f.internal);
  const activityMatches = activities.filter((a) => a.name.toLowerCase().includes(activityQ.trim().toLowerCase()));
  const list = useMemo(() => (data?.classes ?? []).filter(c => new Date(c.starts_at).toDateString() === day.toDateString()), [data, day]);
  const clash = conflicts(list);
  const cols = [...rooms.map(r => ({ id: r.id as string | null, name: r.name })), ...(list.some(c => !c.facility_id) ? [{ id: null, name: "Sin sala" }] : [])];
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["facilities", tenantId] }); void qc.invalidateQueries({ queryKey: ["activities", tenantId] }); };
  const addRoom = useMutation({ mutationFn: async () => { if (!tenantId || !name.trim()) throw new Error("Escribe el nombre de la sala"); const r = await supabase.from("facilities").insert({ tenant_id: tenantId, name: name.trim(), kind: "other", internal: true, active: false }); if (r.error) throw r.error; }, onSuccess: () => { setName(""); refresh(); toast.success("Sala creada"); }, onError: err });
  const renameRoom = useMutation({ mutationFn: async (v: { id: string; name: string }) => { if (!tenantId || !v.name.trim()) throw new Error("Escribe el nombre de la sala"); const r = await supabase.from("facilities").update({ name: v.name.trim() }).eq("id", v.id).eq("tenant_id", tenantId); if (r.error) throw r.error; }, onSuccess: () => { setEditingRoomId(null); setEditingRoomName(""); refresh(); toast.success("Sala actualizada"); }, onError: err });
  const removeRoom = useMutation({ mutationFn: async (id: string) => {
    if (!tenantId) throw new Error("No hay box activo");
    const a = await supabase.from("activity_types").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
    if (a.error) throw a.error;
    const t = await supabase.from("class_templates").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
    if (t.error) throw t.error;
    const c = await supabase.from("classes").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
    if (c.error) throw c.error;
    const d = await supabase.from("facilities").delete().eq("id", id).eq("tenant_id", tenantId);
    if (d.error) throw d.error;
  }, onSuccess: () => { refresh(); toast.success("Sala eliminada"); }, onError: err });
  const setDefault = useMutation({ mutationFn: async (v: { activity: string; room: string | null }) => { const r = await supabase.from("activity_types").update({ facility_id: v.room }).eq("id", v.activity); if (r.error) throw r.error; }, onSuccess: refresh, onError: err });
  const move = (n: number) => setDay(d => { const x = new Date(d); x.setDate(x.getDate() + n); return x; });
  const top = (iso: string) => { const d = new Date(iso); return (d.getHours() + d.getMinutes() / 60 - START_H) * PX; };

  if (!canView) {
    return <AppShell title="Salas"><p className="text-sm text-muted-foreground">No tienes permiso para ver salas.</p></AppShell>;
  }
  return (
    <AppShell title="Salas">
      <Tabs value={tab} onValueChange={(v) => setTab(v as "config" | "schedule")}>
        <TabsList className={cn("mb-5 grid w-full", canManage ? "grid-cols-2" : "grid-cols-1")}>
          {canManage && <TabsTrigger value="config">Configuración</TabsTrigger>}
          <TabsTrigger value="schedule">Agenda</TabsTrigger>
        </TabsList>

        {canManage && (
          <TabsContent value="config" className="space-y-4">
            <section className="rounded-xl border border-border bg-card p-4">
              <p className="text-sm text-muted-foreground">Salas internas activas</p>
              <p className="mt-1 text-2xl font-bold">{rooms.length}</p>
              <p className="mt-1 text-xs text-muted-foreground">Configura primero tus salas y después revisa la agenda del día.</p>
            </section>
            <section className="space-y-4">
              <div>
                <h2 className="mb-2 font-semibold">Salas del box</h2>
                <p className="mb-2 text-sm text-muted-foreground">Uso interno: los socios no las reservan, solo ven en su clase dónde se hace.</p>
                <div className="flex gap-2"><Input placeholder="Box principal, Sala 2…" value={name} onChange={(e) => setName(e.target.value)} /><Button disabled={addRoom.isPending} onClick={() => addRoom.mutate()}><Plus className="mr-1 h-4 w-4" />Sala</Button></div>
                {rooms.length > 0 && (
                  <div className="mt-3 space-y-2">{rooms.map((r) => (
                    <div key={r.id} className="flex items-center gap-2 rounded-lg border border-border bg-card p-2">
                      {editingRoomId === r.id ? (
                        <>
                          <Input value={editingRoomName} onChange={(e) => setEditingRoomName(e.target.value)} aria-label={`Nombre de ${r.name}`} />
                          <Button size="icon" variant="ghost" aria-label="Guardar sala" disabled={renameRoom.isPending} onClick={() => renameRoom.mutate({ id: r.id, name: editingRoomName })}><Check className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" aria-label="Cancelar edición" onClick={() => { setEditingRoomId(null); setEditingRoomName(""); }}><X className="h-4 w-4" /></Button>
                          <Button size="icon" variant="ghost" aria-label={`Eliminar ${r.name}`} disabled={removeRoom.isPending} onClick={() => { if (confirm(`¿Eliminar ${r.name}?`)) { removeRoom.mutate(r.id); setEditingRoomId(null); setEditingRoomName(""); } }}><Trash2 className="h-4 w-4 text-destructive" /></Button>
                        </>
                      ) : (
                        <>
                          <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                          <Button size="icon" variant="ghost" aria-label={`Editar ${r.name}`} onClick={() => { setEditingRoomId(r.id); setEditingRoomName(r.name); }}><Pencil className="h-4 w-4" /></Button>
                        </>
                      )}
                    </div>
                  ))}</div>
                )}
              </div>
              {rooms.length > 0 && (
                <div>
                  <h2 className="mb-2 font-semibold">Sala habitual por actividad</h2>
                  <p className="mb-2 text-sm text-muted-foreground">Las clases nuevas de esa actividad se colocan en su sala automáticamente.</p>
                  <Input className="mb-3" placeholder="Buscar actividad…" value={activityQ} onChange={(e) => setActivityQ(e.target.value)} aria-label="Buscar actividad" />
                  <div className="space-y-2">
                    {activityMatches.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                        <span className="flex min-w-0 items-center gap-2 text-sm font-medium"><ActivityMark url={a.logo_url} name={a.name} className="h-7 w-7 shrink-0" /><span className="truncate">{a.name}</span></span>
                        <div className="w-44"><Select value={a.facility_id ?? "none"} onValueChange={(v) => setDefault.mutate({ activity: a.id, room: v === "none" ? null : v })}><SelectTrigger aria-label={`Sala de ${a.name}`}><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sin sala</SelectItem>{rooms.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></div>
                      </div>
                    ))}
                    {!activityMatches.length && <p className="py-3 text-sm text-muted-foreground">Ninguna actividad coincide con la búsqueda.</p>}
                  </div>
                </div>
              )}
            </section>
          </TabsContent>
        )}

        <TabsContent value="schedule" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button size="icon" variant="outline" aria-label="Día anterior" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button>
            <p className="min-w-40 text-center font-semibold capitalize">{day.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" })}</p>
            <Button size="icon" variant="outline" aria-label="Día siguiente" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button>
            <div className="ml-auto w-56"><Select value={coach} onValueChange={setCoach}><SelectTrigger aria-label="Filtrar por profesor"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos los profesores</SelectItem>{coaches.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}</SelectContent></Select></div>
          </div>
          {cols.length === 0 ? (
            <section className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">{canManage ? "Todavía no hay salas. Configúralas antes de revisar la agenda." : "El box aún no tiene salas configuradas."}</p>
              {canManage && <Button className="mt-3" variant="outline" onClick={() => setTab("config")}>Ir a configuración</Button>}
            </section>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border bg-card">
              <div className="flex min-w-max">
                <div className="sticky left-0 z-10 w-12 shrink-0 border-r border-border bg-card pt-9">{Array.from({ length: END_H - START_H }, (_, i) => <div key={i} style={{ height: PX }} className="pr-1 text-right text-[10px] text-muted-foreground">{String(START_H + i).padStart(2, "0")}:00</div>)}</div>
                {cols.map((col) => (
                  <div key={col.id ?? "none"} className="w-48 shrink-0 border-r border-border last:border-r-0">
                    <p className="h-9 truncate border-b border-border px-2 py-2 text-xs font-semibold">{col.name}</p>
                    <div className="relative" style={{ height: (END_H - START_H) * PX, backgroundImage: `repeating-linear-gradient(to bottom, var(--border) 0 1px, transparent 1px ${PX}px)` }}>
                      {list.filter((c) => (c.facility_id ?? null) === col.id).map((c) => {
                        const act = activities.find((a) => a.id === c.activity_type_id);
                        const dim = coach !== "all" && c.coach_id !== coach;
                        const bad = clash.room.has(c.id) || clash.coach.has(c.id);
                        const h = Math.max(28, ((new Date(c.ends_at).getTime() - new Date(c.starts_at).getTime()) / 36e5) * PX - 2);
                        return (
                          <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} style={{ top: top(c.starts_at), height: h }} className={cn("absolute inset-x-1 overflow-hidden rounded-md border-l-4 bg-primary/10 p-1.5 text-xs hover:bg-primary/20", bad ? "border-destructive bg-destructive/10" : "border-primary", c.status === "cancelled" && "line-through opacity-50", dim && "opacity-25")}>
                            <span className="flex items-center gap-1 font-semibold"><ActivityMark url={act?.logo_url} name={act?.name ?? c.title} className="h-4 w-4 shrink-0" /><span className="truncate">{c.title}</span></span>
                            <span className="block text-muted-foreground">{new Date(c.starts_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}–{new Date(c.ends_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</span>
                            <span className="block truncate">{coachLabel(coaches, c.coach_id, c.coach_name) ?? "Sin profesor"} · {occupied(data?.counts[c.id] ?? EMPTY_COUNTS)}/{c.capacity}</span>
                            {bad && <span className="flex items-center gap-1 font-medium text-destructive"><AlertTriangle className="h-3 w-3" />{clash.room.has(c.id) ? "Sala solapada" : "Profesor duplicado"}</span>}
                          </Link>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
