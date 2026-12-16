import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { EMPTY_COUNTS, WEEKDAYS, classesQuery, exerciseImageUrl, exercisesQuery, hidePlatformExercise, normalizeWeekStartsOn, setExerciseActivities, settingsQuery, templatesQuery, unhidePlatformExercise, weekRange, type Exercise } from "@/lib/data/box";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { confirmed, occupied } from "@/lib/access/attendance";
import { newClassError, weekPlan } from "@/lib/access/class-state";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";
import { GymCalendar } from "@/components/GymCalendar";
import { InfoHelp } from "@/components/InfoHelp";
import { coachesQuery, activitiesQuery, eventsQuery } from "@/lib/data/gym";
import { coachLabel } from "@/lib/access/coach";
import { PersonAvatar } from "@/components/PersonAvatar";
import { ActivityMark } from "@/components/ActivityMark";
import { facilitiesQuery } from "@/lib/data/facilities";
import { EXERCISE_UNITS, UNIT_LABEL, type ExerciseUnit, unitSupportsPercentRm } from "@/lib/training/units";

export const Route = createFileRoute("/_authenticated/admin/classes")({ head: pageHead("Clases", "Horario, WODs, ejercicios y reglas del box."), component: AdminClasses });

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Error");
const ok = <T,>(r: { error: unknown; data?: unknown }) => { if (r.error) throw r.error; return r.data as T; };

function AdminClasses() {
  const { tenantId, can } = useSession();
  const canTemplates = can("class_templates.manage");
  const canRules = can("settings.manage");
  if (!tenantId) return <AppShell title="Clases"><p className="text-sm text-muted-foreground">No tienes box activo.</p></AppShell>;
  return (
    <AppShell title="Clases">
      <Tabs defaultValue="week">
        <TabsList className="mb-1 flex h-auto w-full flex-wrap justify-start gap-1">
          <TabsTrigger value="week">Semana</TabsTrigger>
          {canTemplates && <TabsTrigger value="schedule">Horario fijo</TabsTrigger>}
          {can("exercises.manage") && <TabsTrigger value="exercises">Ejercicios</TabsTrigger>}
          {canRules && <TabsTrigger value="rules">Reglas</TabsTrigger>}
        </TabsList>
        <TabsContent value="week"><Week tenantId={tenantId} /></TabsContent>
        {canTemplates && <TabsContent value="schedule"><Schedule tenantId={tenantId} /></TabsContent>}
        {can("exercises.manage") && <TabsContent value="exercises"><Exercises tenantId={tenantId} /></TabsContent>}
        {canRules && <TabsContent value="rules"><Rules tenantId={tenantId} /></TabsContent>}
      </Tabs>
    </AppShell>
  );
}

function Week({ tenantId }: { tenantId: string }) {
  const [week, setWeek] = useState(0);
  const { can } = useSession(); const canGenerate = can("classes.create_delete") && can("classes.assign_coach");
  const qc = useQueryClient();
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const weekStartsOn = normalizeWeekStartsOn(settings?.week_starts_on);
  const { data } = useQuery(classesQuery(tenantId, week, weekStartsOn));
  const gen = useMutation({
    mutationFn: async () => {
      if (!can("classes.create_delete") || !can("classes.assign_coach")) throw new Error("No tienes permiso para crear la semana");
      return ok<number>(await supabase.rpc("generate_week_classes", { _tenant: tenantId, _week_start: weekRange(week, weekStartsOn).from.toLocaleDateString("sv-SE") }));
    },
    onSuccess: (n) => { toast.success(n ? `${n} ${n === 1 ? "clase creada" : "clases creadas"}` : "La semana ya estaba creada"); setConfirm(false); qc.invalidateQueries({ queryKey: ["classes"] }); }, onError: err,
  });
  const [confirm, setConfirm] = useState(false);
  const classes = data?.classes ?? [];
  const total = classes.reduce((a, c) => a + occupied(data?.counts[c.id] ?? EMPTY_COUNTS), 0);
  const cap = classes.filter((c) => c.status !== "cancelled").reduce((a, c) => a + c.capacity, 0);
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        {can("classes.create_delete") && <NewClass tenantId={tenantId} />}
        {canGenerate && <Button variant="outline" onClick={() => setConfirm(true)} disabled={gen.isPending}>Crear semana del {weekRange(week, weekStartsOn).from.toLocaleDateString("es-ES",{day:"numeric",month:"short"})}</Button>}
        {canGenerate && <InfoHelp label="Crear semana">Crea las clases a partir del horario fijo activo, sin duplicar las ya generadas. Los cambios en el horario fijo se aplican al generar nuevas clases.</InfoHelp>}
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Clases</p><p className="font-display text-xl font-bold">{classes.length}</p></div>
        <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Canceladas</p><p className="font-display text-xl font-bold">{classes.filter((c) => c.status === "cancelled").length}</p></div>
        <div className="rounded-lg border border-border bg-card p-3"><p className="text-xs text-muted-foreground">Ocupación</p><p className="font-display text-xl font-bold">{cap ? Math.round((total / cap) * 100) : 0}%</p></div>
      </div>
      {classes.length === 0 && <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No hay clases esta semana. Crea una clase suelta o genera la semana desde el horario fijo.</p>}
      <GymCalendar staff onWeekChange={setWeek} />
      {confirm && <WeekConfirm tenantId={tenantId} week={week} weekStartsOn={weekStartsOn} existing={data?.classes} pending={gen.isPending} onClose={() => setConfirm(false)} onConfirm={() => gen.mutate()} />}
    </div>
  );
}

const PLAN_NOTE = { new: "", exists: "Ya creada", closed: "Cierre" };
function WeekConfirm({ tenantId, week, weekStartsOn, existing, pending, onClose, onConfirm }: { tenantId: string; week: number; weekStartsOn: 0 | 1; existing: { template_id?: string | null; starts_at: string }[] | undefined; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  const { can } = useSession();
  const templates = useQuery(templatesQuery(tenantId));
  const closures = useQuery(eventsQuery(tenantId));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { from, to } = weekRange(week, weekStartsOn); const last = new Date(to); last.setDate(to.getDate() - 1);
  const fmt = (d: Date) => d.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
  const ready = !!templates.data && !!closures.data && !!existing;
  const failed = templates.isError || closures.isError;
  const plan = ready ? weekPlan(templates.data, from.toLocaleDateString("sv-SE"), existing, closures.data) : [];
  const fresh = plan.filter(r => r.state === "new").length;
  const days = [...new Set(plan.map(r => r.day))];
  const time = (d: Date) => d.toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" });
  return <Dialog open onOpenChange={(o) => { if (!o && !pending) onClose(); }}>
    <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
      <DialogHeader><DialogTitle>Crear la semana del {fmt(from)} al {fmt(last)}</DialogTitle><DialogDescription>Revisa las clases del horario fijo antes de crearlas. No se crea nada hasta que confirmes.</DialogDescription></DialogHeader>
      {failed ? <p role="alert" className="text-sm text-destructive">No se pudo cargar el horario fijo. Cierra e inténtalo de nuevo.</p>
        : !ready ? <p className="text-sm text-muted-foreground">Cargando el horario…</p>
        : !plan.length ? <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No hay clases activas en el horario fijo, así que no hay nada que crear. {can("class_templates.manage") ? "Añádelas o actívalas en la pestaña «Horario fijo»." : "El horario fijo lo configura quien tenga permiso de horario fijo."}</p>
        : <div className="space-y-4">
          <p className="text-sm font-medium">{fresh ? `Se ${fresh === 1 ? "creará 1 clase" : `crearán ${fresh} clases`}` : "Esta semana ya está creada: no hay clases nuevas"}{plan.length > fresh && fresh > 0 ? ` · ${plan.length - fresh} no se ${plan.length - fresh === 1 ? "creará" : "crearán"}` : ""}</p>
          {days.map(day => <section key={day}>
            <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{new Date(`${day}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" })}</h3>
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {plan.filter(r => r.day === day).map(r => { const t = r.template; const coach = coachLabel(coaches, t.coach_id, t.coach_name); return <li key={t.id} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-3 py-2 ${r.state === "new" ? "" : "opacity-60"}`}>
                <div className="min-w-0"><p className="truncate text-sm font-medium"><span className="font-mono tabular-nums">{time(r.start)}</span> · {t.title}</p><p className="truncate text-xs text-muted-foreground">{t.duration_min} min · {coach || "Sin profesor"} · Aforo {t.capacity}</p></div>
                {r.state !== "new" && <Badge variant={r.state === "closed" ? "destructive" : "secondary"} className="shrink-0">{r.state === "closed" && r.closure ? `Cierre: ${r.closure}` : PLAN_NOTE[r.state]}</Badge>}
              </li>; })}
            </ul>
          </section>)}
        </div>}
      <DialogFooter><Button variant="outline" disabled={pending} onClick={onClose}>Cancelar</Button><Button disabled={pending || !fresh} onClick={onConfirm}>{pending ? "Creando…" : fresh ? `Crear ${fresh} ${fresh === 1 ? "clase" : "clases"}` : "Nada que crear"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}

function NewClass({ tenantId }: { tenantId: string }) {
  const { user, can } = useSession(); const qc = useQueryClient();
  const assign = can("classes.assign_coach");
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: facilities = [] } = useQuery(facilitiesQuery(tenantId));
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const rooms = facilities;
  const blank = () => ({ title: "", date: new Date().toLocaleDateString("sv-SE"), time: "18:00", duration: 60, coach: "none", activity: "none", room: "auto", capacity: 16, min: settings?.default_min_attendees ?? 3, cancel: settings?.default_cancel_hours ?? 4 });
  const [open, setOpen] = useState(false); const [f, setF] = useState(blank);
  const save = useMutation({
    mutationFn: async () => {
      if (!can("classes.create_delete")) throw new Error("No tienes permiso para crear clases");
      const start = new Date(`${f.date}T${f.time}`);
      const problem = newClassError({ title: f.title, start, durationMin: f.duration, capacity: f.capacity, minAttendees: f.min });
      if (problem) throw new Error(problem);
      const coachId = assign ? (f.coach === "none" ? null : f.coach) : (user?.id ?? null);
      ok(await supabase.from("classes").insert({ tenant_id: tenantId, title: f.title.trim(), starts_at: start.toISOString(), ends_at: new Date(start.getTime() + f.duration * 60000).toISOString(), capacity: f.capacity, min_attendees: f.min, cancel_hours_before: f.cancel, activity_type_id: f.activity === "none" ? null : f.activity, coach_id: coachId, coach_name: coaches.find((c) => c.user_id === coachId)?.full_name ?? null, ...(f.room === "auto" ? {} : { facility_id: f.room }) }));
      return start;
    },
    onSuccess: (start) => { toast.success(`Clase creada para el ${start.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" })}`); setOpen(false); setF(blank()); void qc.invalidateQueries({ queryKey: ["classes"] }); }, onError: err,
  });
  return <>
    <Button onClick={() => { setF(blank()); setOpen(true); }}>Crear clase</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader><DialogTitle>Crear clase suelta</DialogTitle><DialogDescription>Una clase para un día concreto, fuera del horario fijo. No se repite cada semana.</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-3">
          <label className="col-span-2 text-xs text-muted-foreground">Actividad<Select value={f.activity} onValueChange={(v) => setF({ ...f, activity: v, title: f.title || (activities.find((a) => a.id === v)?.name ?? "") })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sin actividad</SelectItem>{activities.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></label>
          <label className="col-span-2 text-xs text-muted-foreground">Nombre de la clase<Input value={f.title} maxLength={80} placeholder="Especial sábado" onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Día<Input type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></label>
          <label className="text-xs text-muted-foreground">Hora<Input type="time" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })} /></label>
          {assign && <label className="text-xs text-muted-foreground">Profesor<Select value={f.coach} onValueChange={(v) => setF({ ...f, coach: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sin profesor</SelectItem>{coaches.map((c) => <SelectItem key={c.user_id} value={c.user_id}>{c.full_name}</SelectItem>)}</SelectContent></Select></label>}
          <label className="text-xs text-muted-foreground">Espacio<Select value={f.room} onValueChange={(v) => setF({ ...f, room: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="auto">El habitual de la actividad</SelectItem>{rooms.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></label>
          <label className="text-xs text-muted-foreground">Minutos<Input type="number" value={f.duration} onChange={(e) => setF({ ...f, duration: Number(e.target.value) })} /></label>
          <label className="text-xs text-muted-foreground">Aforo máx.<Input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></label>
          <label className="text-xs text-muted-foreground">Mínimo<Input type="number" value={f.min} onChange={(e) => setF({ ...f, min: Number(e.target.value) })} /></label>
          <label className="text-xs text-muted-foreground">Cancelar (h antes)<Input type="number" value={f.cancel} onChange={(e) => setF({ ...f, cancel: Number(e.target.value) })} /></label>
        </div>
        {!assign && <p className="text-xs text-muted-foreground">La clase se crea contigo como profesor.</p>}
        <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button disabled={save.isPending} onClick={() => save.mutate()}>{save.isPending ? "Creando…" : "Crear clase"}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}

function Schedule({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const { data = [] } = useQuery(templatesQuery(tenantId));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: facilities = [] } = useQuery(facilitiesQuery(tenantId));
  const rooms = facilities;
  const blank = { title: "WOD", weekday: 1, start_time: "18:00", duration_min: 60, coach_name: "", coach_id: null as string | null, activity_type_id: null as string | null, facility_id: null as string | null, capacity: 16, min_attendees: 3, cancel_hours_before: 4 };
  const [f, setF] = useState(blank);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [createdInfo, setCreatedInfo] = useState(false);
  const inv = () => qc.invalidateQueries({ queryKey: ["templates"] });
  const add = useMutation({
    mutationFn: async () => {
      const row = { ...f, coach_name: f.coach_name || null };
      return editing ? ok(await supabase.from("class_templates").update(row).eq("id", editing)) : ok(await supabase.from("class_templates").insert({ ...row, tenant_id: tenantId }));
    },
    onSuccess: () => {
      const wasEdit = !!editing;
      setOpen(false);
      setEditing(null);
      setF(blank);
      inv();
      if (wasEdit) toast.success("Clase actualizada · se aplica a las próximas semanas generadas");
      else setCreatedInfo(true);
    },
    onError: err,
  });
  const startEdit = (t: (typeof data)[number]) => { setEditing(t.id); setF({ title: t.title, weekday: t.weekday, start_time: t.start_time.slice(0, 5), duration_min: t.duration_min, coach_name: t.coach_name ?? "", coach_id: t.coach_id, activity_type_id: t.activity_type_id ?? null, facility_id: t.facility_id ?? null, capacity: t.capacity, min_attendees: t.min_attendees, cancel_hours_before: t.cancel_hours_before }); setOpen(true); };
  const startCreate = () => { setEditing(null); setF(blank); setOpen(true); };
  const close = () => { setOpen(false); setEditing(null); setF(blank); };
  const upd = useMutation({ mutationFn: async (v: { id: string; patch: { active: boolean } }) => ok(await supabase.from("class_templates").update(v.patch).eq("id", v.id)), onSuccess: inv, onError: err });
  const del = useMutation({ mutationFn: async (id: string) => ok(await supabase.from("class_templates").delete().eq("id", id)), onSuccess: () => { close(); inv(); }, onError: err });
  const current = editing ? data.find((t) => t.id === editing) : null;
  return (
    <div className="mt-4 space-y-4">
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">Horario fijo</h2>
            <p className="text-sm text-muted-foreground">Gestiona plantillas semanales y abre cada clase para editarla.</p>
          </div>
          <Button size="sm" onClick={startCreate}>Crear nueva clase</Button>
        </div>
      </section>
      {[1, 2, 3, 4, 5, 6, 0].map((d) => { const rows = data.filter((t) => t.weekday === d); if (!rows.length) return null; return (
        <section key={d}><h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">{WEEKDAYS[d]}</h3>
          <div className="space-y-1.5">{rows.map((t) => {
            const activity = activities.find((a) => a.id === t.activity_type_id);
            const coach = coachLabel(coaches, t.coach_id, t.coach_name);
            return (
            <button key={t.id} type="button" onClick={() => startEdit(t)} className="flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2 text-sm text-left transition-colors hover:border-primary/50 hover:bg-accent/30">
              <span className="w-12 shrink-0 font-display font-bold">{t.start_time.slice(0, 5)}</span>
              <ActivityMark url={activity?.logo_url} name={activity?.name ?? t.title} className="h-8 w-8 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{t.title}</p>
                <p className="text-xs text-muted-foreground">{t.min_attendees}-{t.capacity} plazas · cierre {t.cancel_hours_before} h</p>
              </div>
              {coach && <PersonAvatar name={coach} url={coaches.find(c => c.user_id === t.coach_id)?.avatar_url ?? null} className="h-7 w-7 shrink-0" />}
              {!t.active && <Badge variant="secondary" className="shrink-0">Pausada</Badge>}
            </button>
            );
          })}</div></section>); })}

      <Dialog open={open} onOpenChange={(v) => { if (!v) close(); else setOpen(true); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar clase del horario" : "Crear nueva clase"}</DialogTitle>
            <DialogDescription>Los cambios se aplican en las próximas semanas generadas desde el horario fijo.</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder="Nombre" />
            <Select value={String(f.weekday)} onValueChange={(v) => setF({ ...f, weekday: Number(v) })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{[1, 2, 3, 4, 5, 6, 0].map((d) => <SelectItem key={d} value={String(d)}>{WEEKDAYS[d]}</SelectItem>)}</SelectContent></Select>
            <Input type="time" value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} />
            <Select value={f.coach_id ?? "none"} onValueChange={id => { const c = coaches.find(p => p.user_id === id); setF({ ...f, coach_id: c?.user_id ?? null, coach_name: c?.full_name ?? "" }); }}><SelectTrigger><SelectValue placeholder="Profesor" /></SelectTrigger><SelectContent><SelectItem value="none">Sin profesor</SelectItem>{coaches.map(c => <SelectItem key={c.user_id} value={c.user_id}>{c.full_name}</SelectItem>)}</SelectContent></Select>
            <label className="text-xs text-muted-foreground">Actividad<Select value={f.activity_type_id ?? "none"} onValueChange={v => setF({ ...f, activity_type_id: v === "none" ? null : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sin actividad</SelectItem>{activities.map(a => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent></Select></label>
            <label className="text-xs text-muted-foreground">Espacio<Select value={f.facility_id ?? "none"} onValueChange={v => setF({ ...f, facility_id: v === "none" ? null : v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="none">Sin espacio</SelectItem>{rooms.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}</SelectContent></Select></label>
            <label className="text-xs text-muted-foreground">Minutos<Input type="number" value={f.duration_min} onChange={(e) => setF({ ...f, duration_min: Number(e.target.value) })} /></label>
            <label className="text-xs text-muted-foreground">Aforo máx.<Input type="number" value={f.capacity} onChange={(e) => setF({ ...f, capacity: Number(e.target.value) })} /></label>
            <label className="text-xs text-muted-foreground">Mínimo<Input type="number" value={f.min_attendees} onChange={(e) => setF({ ...f, min_attendees: Number(e.target.value) })} /></label>
            <label className="text-xs text-muted-foreground">Cancelar (h antes)<Input type="number" value={f.cancel_hours_before} onChange={(e) => setF({ ...f, cancel_hours_before: Number(e.target.value) })} /></label>
          </div>

          {editing && current && (
            <div className="flex items-center justify-between rounded-lg border border-border px-3 py-2">
              <div>
                <p className="text-sm font-medium">Estado de la plantilla</p>
                <p className="text-xs text-muted-foreground">{current.active ? "Activa para nuevas semanas" : "Pausada, no se generará"}</p>
              </div>
              <Switch checked={current.active} onCheckedChange={(v) => upd.mutate({ id: current.id, patch: { active: v } })} aria-label={`Activar plantilla ${current.title}`} />
            </div>
          )}

          <DialogFooter className="flex-col-reverse gap-2">
            <div>
              {editing && (
                <Button variant="destructive" disabled={del.isPending} onClick={() => confirm("¿Quitar del horario? Esta plantilla ya no se usará al generar semanas.") && del.mutate(editing)}>
                  <Trash2 className="h-4 w-4" />Eliminar
                </Button>
              )}
            </div>
            <div className="flex gap-2">
              <Button variant="ghost" onClick={close}>Cancelar</Button>
              <Button disabled={add.isPending} onClick={() => add.mutate()}>{editing ? "Guardar cambios" : "Crear clase"}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={createdInfo} onOpenChange={setCreatedInfo}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Plantilla añadida al horario fijo</AlertDialogTitle>
            <AlertDialogDescription>
              Esto no crea todavía una clase en el calendario. El horario fijo es solo la plantilla semanal.
              Para que aparezca en Semana / Calendario, ve a la pestaña Semana y pulsa «Crear semana».
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setCreatedInfo(false)}>Entendido</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

const EXERCISE_CATS: { id: string; label: string }[] = [
  { id: "weightlifting", label: "Halterofilia / fuerza" },
  { id: "gymnastics", label: "Gimnásticos" },
  { id: "metcon", label: "Metcon" },
  { id: "monostructural", label: "Cardio" },
];
const CAT_LABEL = Object.fromEntries(EXERCISE_CATS.map((c) => [c.id, c.label]));

type ExerciseForm = {
  name: string; category: string; uses_load: boolean; unit: ExerciseUnit;
  activity_type_ids: string[]; description: string; image_url: string;
};
const blankExercise = (): ExerciseForm => ({
  name: "", category: "weightlifting", uses_load: true, unit: "kg",
  activity_type_ids: [], description: "", image_url: "",
});

function Exercises({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const { data = [] } = useQuery(exercisesQuery(tenantId, { includeHidden: true }));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const [f, setF] = useState<ExerciseForm>(blankExercise);
  const [editId, setEditId] = useState<string | null>(null);
  const [editingPlatform, setEditingPlatform] = useState(false);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [actFilter, setActFilter] = useState<string>("all");
  const [showHidden, setShowHidden] = useState(false);
  const inv = () => qc.invalidateQueries({ queryKey: ["exercises"] });
  const setUnit = (unit: ExerciseUnit) => setF({ ...f, unit, uses_load: unitSupportsPercentRm(unit) ? f.uses_load || true : false });
  const close = () => { setOpen(false); setEditId(null); setEditingPlatform(false); setF(blankExercise()); setConfirmDelete(false); };
  const openCreate = () => { setEditId(null); setEditingPlatform(false); setF(blankExercise()); setOpen(true); };
  const openEdit = (e: Exercise) => {
    const isPlatform = e.tenant_id === null;
    setEditId(e.id);
    setEditingPlatform(isPlatform);
    setF({
      name: e.name, category: e.category, uses_load: e.uses_load, unit: (e.unit as ExerciseUnit) || "kg",
      activity_type_ids: e.activity_type_ids, description: e.description ?? "", image_url: e.image_url ?? "",
    });
    setOpen(true);
  };
  const toggleAct = (id: string) => setF((prev) => ({
    ...prev,
    activity_type_ids: prev.activity_type_ids.includes(id) ? prev.activity_type_ids.filter((x) => x !== id) : [...prev.activity_type_ids, id],
  }));
  const save = useMutation({
    mutationFn: async () => {
      if (editingPlatform) {
        await setExerciseActivities(tenantId, editId!, f.activity_type_ids);
        return;
      }
      if (!f.name.trim()) throw new Error("Pon un nombre");
      const row = {
        name: f.name.trim(), category: f.category, uses_load: f.uses_load, unit: f.unit, rm_lift: null,
        description: f.description.trim() || null,
        image_url: f.image_url.trim() || null,
      };
      let id = editId;
      if (editId) ok(await supabase.from("exercises").update(row).eq("id", editId).eq("tenant_id", tenantId));
      else {
        const created = ok<{ id: string }>(await supabase.from("exercises").insert({ tenant_id: tenantId, ...row }).select("id").single());
        id = created.id;
      }
      await setExerciseActivities(tenantId, id!, f.activity_type_ids);
    },
    onSuccess: () => { const editing = !!editId; close(); inv(); toast.success(editing ? "Ejercicio actualizado" : "Ejercicio añadido"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: async (id: string) => ok(await supabase.from("exercises").delete().eq("id", id).eq("tenant_id", tenantId)),
    onSuccess: () => { close(); inv(); toast.success("Ejercicio eliminado"); },
    onError: err,
  });
  const hide = useMutation({
    mutationFn: (id: string) => hidePlatformExercise(tenantId, id),
    onSuccess: () => { inv(); toast.success("Ejercicio oculto en este box"); },
    onError: err,
  });
  const unhide = useMutation({
    mutationFn: (id: string) => unhidePlatformExercise(tenantId, id),
    onSuccess: () => { inv(); toast.success("Ejercicio visible de nuevo"); },
    onError: err,
  });
  const actName = (ids: string[]) => ids.map((id) => activities.find((a) => a.id === id)?.name).filter(Boolean).join(", ");
  const visible = data.filter((e) => showHidden ? e.hidden : !e.hidden);
  const hiddenCount = data.filter((e) => e.hidden).length;
  const filtered = visible.filter((e) => {
    if (cat !== "all" && e.category !== cat) return false;
    if (actFilter !== "all" && !e.activity_type_ids.includes(actFilter)) return false;
    if (q.trim() && !e.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    return true;
  });
  return (
    <div className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Incluye el catálogo Meowscle (editable en consola) y los ejercicios propios del box. Puedes ocultar los de plataforma.</p>
        <div className="flex shrink-0 gap-2">
          {hiddenCount > 0 && (
            <Button size="sm" variant="outline" onClick={() => setShowHidden((v) => !v)}>
              {showHidden ? "Ver visibles" : `Ocultos (${hiddenCount})`}
            </Button>
          )}
          {!showHidden && <Button size="sm" onClick={openCreate}><Plus className="h-4 w-4" />Añadir</Button>}
        </div>
      </div>
      <Input placeholder="Buscar ejercicio…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
        <button type="button" aria-pressed={cat === "all"} onClick={() => setCat("all")} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", cat === "all" ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground")}>Todos</button>
        {EXERCISE_CATS.map((c) => (
          <button key={c.id} type="button" aria-pressed={cat === c.id} onClick={() => setCat(c.id)} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", cat === c.id ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground")}>{c.label}</button>
        ))}
      </div>
      {activities.length > 0 && (
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por actividad">
          <button type="button" aria-pressed={actFilter === "all"} onClick={() => setActFilter("all")} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", actFilter === "all" ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground")}>Cualquier actividad</button>
          {activities.map((a) => (
            <button key={a.id} type="button" aria-pressed={actFilter === a.id} onClick={() => setActFilter(a.id)} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", actFilter === a.id ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground")}>{a.name}</button>
          ))}
        </div>
      )}
      {!filtered.length && <p className="py-6 text-center text-sm text-muted-foreground">{data.length ? "Ningún ejercicio coincide con la búsqueda o el filtro." : "Aún no hay ejercicios. Pulsa Añadir para crear el primero."}</p>}
      <div className="space-y-2">
        {filtered.map((e) => {
          const platform = e.tenant_id === null;
          return (
            <div key={e.id} className={cn("flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-sm", e.hidden && "opacity-70")}>
              <img src={exerciseImageUrl(e)} alt="" className="h-10 w-10 shrink-0 rounded-md bg-muted object-cover" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{e.name}{platform && <span className="ml-1.5 text-[10px] font-normal uppercase tracking-wide text-muted-foreground">Meowscle</span>}</p>
                <p className="truncate text-xs text-muted-foreground">{CAT_LABEL[e.category] ?? e.category} · marca en {UNIT_LABEL[(e.unit as ExerciseUnit)] ?? e.unit}{e.uses_load ? " · usa carga" : ""}{e.activity_type_ids.length ? ` · ${actName(e.activity_type_ids)}` : ""}</p>
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                {platform && (
                  e.hidden
                    ? <Button size="icon" variant="ghost" aria-label={`Mostrar ${e.name}`} disabled={unhide.isPending} onClick={() => unhide.mutate(e.id)}><Eye className="h-4 w-4" /></Button>
                    : <Button size="icon" variant="ghost" aria-label={`Ocultar ${e.name}`} disabled={hide.isPending} onClick={() => hide.mutate(e.id)}><EyeOff className="h-4 w-4" /></Button>
                )}
                {!e.hidden && <Button size="icon" variant="ghost" aria-label={`Editar ${e.name}`} onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>}
              </div>
            </div>
          );
        })}
      </div>

      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingPlatform ? "Ejercicio Meowscle" : editId ? "Editar ejercicio" : "Nuevo ejercicio"}</DialogTitle>
            <DialogDescription>
              {editingPlatform
                ? "El contenido lo gestiona la plataforma. Aquí solo puedes vincular actividades del box."
                : "La unidad define cómo los socios registran su marca. El % RM en clase solo aplica a kg y lb."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            {!editingPlatform && (
              <>
                <label className="text-sm">Nombre<Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Back squat, Pull-up…" /></label>
                <label className="text-sm">Tipo
                  <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v })}>
                    <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                    <SelectContent>{EXERCISE_CATS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
                <label className="text-sm">Unidad de la marca
                  <Select value={f.unit} onValueChange={(v) => setUnit(v as ExerciseUnit)}>
                    <SelectTrigger className="mt-1" aria-label="Unidad de la marca"><SelectValue /></SelectTrigger>
                    <SelectContent>{EXERCISE_UNITS.map((u) => <SelectItem key={u} value={u}>{UNIT_LABEL[u]}</SelectItem>)}</SelectContent>
                  </Select>
                </label>
                <label className="flex items-center justify-between gap-3 text-sm">Usa carga (pesas)<Switch checked={f.uses_load} onCheckedChange={(v) => setF({ ...f, uses_load: v })} /></label>
                <label className="text-sm">Explicación
                  <Textarea className="mt-1" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Cómo se ejecuta el movimiento…" />
                </label>
                <label className="text-sm">URL de imagen (https)
                  <Input className="mt-1" type="url" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} placeholder="https://… (vacío = gato Meowscle)" />
                </label>
              </>
            )}
            {editingPlatform && (
              <div className="rounded-lg border border-border bg-muted/40 p-3 text-sm">
                <p className="font-medium">{f.name}</p>
                <p className="mt-1 text-xs text-muted-foreground">{CAT_LABEL[f.category] ?? f.category} · {UNIT_LABEL[f.unit]}</p>
                {f.description.trim() && <p className="mt-2 whitespace-pre-line text-muted-foreground">{f.description}</p>}
              </div>
            )}
            {activities.length > 0 && (
              <fieldset>
                <legend className="text-sm">Actividades</legend>
                <p className="mb-2 text-xs text-muted-foreground">Marca en qué actividades del box se usa este ejercicio.</p>
                <div className="flex flex-wrap gap-1.5">
                  {activities.map((a) => {
                    const on = f.activity_type_ids.includes(a.id);
                    return (
                      <button key={a.id} type="button" aria-pressed={on} onClick={() => toggleAct(a.id)} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", on ? "border-primary bg-primary/10 text-foreground" : "border-dashed border-border text-muted-foreground")}>
                        {a.name}
                      </button>
                    );
                  })}
                </div>
              </fieldset>
            )}
          </div>
          <DialogFooter className="flex-col gap-2">
            <div className="flex w-full flex-wrap gap-2">
              <Button className="flex-1" disabled={save.isPending || (!editingPlatform && !f.name.trim())} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : editingPlatform || editId ? "Guardar" : "Crear ejercicio"}</Button>
              <Button variant="ghost" onClick={close}>Cancelar</Button>
            </div>
            {editId && !editingPlatform && (
              <Button variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" />Eliminar ejercicio
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar «{f.name.trim() || "este ejercicio"}»?</AlertDialogTitle>
            <AlertDialogDescription>Se quitará de la biblioteca. En los WODs donde aparezca quedará sin ejercicio enlazado; las marcas de socios asociadas se borrarán. No se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={del.isPending} onClick={(e) => { e.preventDefault(); if (editId) del.mutate(editId); }}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function Rules({ tenantId }: { tenantId: string }) {
  const qc = useQueryClient();
  const { data } = useQuery(settingsQuery(tenantId));
  const [f, setF] = useState<{ rounding_kg: number; default_cancel_hours: number; default_min_attendees: number } | null>(null);
  const v = f ?? { rounding_kg: Number(data?.rounding_kg ?? 2.5), default_cancel_hours: data?.default_cancel_hours ?? 4, default_min_attendees: data?.default_min_attendees ?? 3 };
  const save = useMutation({ mutationFn: async () => ok(await supabase.from("tenant_settings").upsert({ tenant_id: tenantId, ...v })), onSuccess: () => { toast.success("Reglas guardadas"); qc.invalidateQueries({ queryKey: ["settings"] }); }, onError: err });
  return (
    <section className="mt-4 space-y-3 rounded-xl border border-border bg-card p-4">
      <div><Label>Redondeo de kilos (disco más pequeño)</Label><Input inputMode="decimal" value={v.rounding_kg} onChange={(e) => setF({ ...v, rounding_kg: Number(e.target.value.replace(",", ".")) || 0 })} /></div>
      <div><Label>Horas antes para cancelar si no se llega al mínimo</Label><Input type="number" value={v.default_cancel_hours} onChange={(e) => setF({ ...v, default_cancel_hours: Number(e.target.value) })} /></div>
      <div><Label>Mínimo de confirmados por defecto</Label><Input type="number" value={v.default_min_attendees} onChange={(e) => setF({ ...v, default_min_attendees: Number(e.target.value) })} /></div>
      <InfoHelp label="Cancelación por mínimo">Solo Voy cuenta como confirmación. Al llegar a la antelación configurada, el gimnasio cancela las clases que no alcanzan el mínimo; la comprobación se realiza cada 15 minutos.</InfoHelp>
      <Button size="sm" onClick={() => save.mutate()}>Guardar</Button>
    </section>
  );
}
