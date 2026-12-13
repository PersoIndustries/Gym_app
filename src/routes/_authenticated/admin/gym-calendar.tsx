import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { eventsQuery, plansQuery, saveEvent, deleteEvent, type GymEvent } from "@/lib/data/gym";
import { closureError, closureLabel, dayClosure, emptyClosure, openPlanNames, sortClosures, type ClosureForm } from "@/lib/access/closures";
import { dayKey, eventsOnDay, monthCells, monthKey, shiftMonth } from "@/lib/access/events";
import { weekDayLabels } from "@/lib/access/calendar";
import { normalizeWeekStartsOn, settingsQuery } from "@/lib/data/box";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/admin/gym-calendar")({ head: pageHead("Vacaciones y cierres", "Calendario de vacaciones y cierres del gimnasio."), component: GymClosures });

const fmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

function GymClosures() {
  const { tenantId } = useSession();
  const qc = useQueryClient();
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const weekStartsOn = normalizeWeekStartsOn(settings?.week_starts_on);
  const { data: events = [], isError, isLoading } = useQuery(eventsQuery(tenantId));
  const { data: plans = [] } = useQuery(plansQuery(tenantId));
  const today = dayKey(new Date());
  const [ym, setYm] = useState(() => monthKey(new Date()));
  const [selected, setSelected] = useState(today);
  const [form, setForm] = useState<ClosureForm | null>(null);
  const [removing, setRemoving] = useState<GymEvent | null>(null);
  const inv = () => { qc.invalidateQueries({ queryKey: ["gym-events"] }); qc.invalidateQueries({ queryKey: ["classes"] }); };
  const add = useMutation({
    mutationFn: async (f: ClosureForm) => { if (!tenantId) throw new Error("Selecciona un box"); const err = closureError(f); if (err) throw new Error(err); await saveEvent(tenantId, f); },
    onSuccess: () => { inv(); setForm(null); toast.success("Cierre guardado"); },
    onError: e => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const remove = useMutation({ mutationFn: deleteEvent, onSuccess: () => { inv(); setRemoving(null); toast.success("Cierre eliminado"); }, onError: () => toast.error("No se pudo eliminar") });
  const [y = 0, m = 1] = ym.split("-").map(Number);
  const monthName = new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" });
  const onDay = eventsOnDay(events, selected);
  const list = sortClosures(events, new Date());
  const row = (e: GymEvent, compact = false) => {
    const open = openPlanNames(e, plans); const past = new Date(e.ends_at) < new Date();
    return <div key={e.id} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3 rounded-lg border border-border bg-card p-4", past && "opacity-60")}>
      <div className="min-w-0">
        <h3 className="font-semibold"><span className="break-words">{e.title}</span> <span className={cn("ml-1 rounded-full px-2 py-0.5 text-xs font-medium", e.blocks_classes ? "bg-warning/20 text-warning" : "bg-muted text-muted-foreground")}>{closureLabel(e)}</span>{past && <span className="ml-1 text-xs font-normal text-muted-foreground">Pasado</span>}</h3>
        <p className="mt-1 text-sm">{fmt(e.starts_at)} — {fmt(e.ends_at)}</p>
        {e.description && !compact && <p className="mt-1 text-sm text-muted-foreground">{e.description}</p>}
        {open.length > 0 && <p className="mt-1 text-sm"><span className="font-medium">Pueden entrar:</span> {open.join(", ")}</p>}
      </div>
      <Button size="icon" variant="ghost" className="shrink-0 text-destructive hover:text-destructive" aria-label={`Eliminar ${e.title}`} onClick={() => setRemoving(e)}><Trash2 /></Button>
    </div>;
  };
  return <AppShell title="Vacaciones y cierres">
    <div className="mb-3 flex items-center justify-between gap-2">
      <div className="flex min-w-0 items-center gap-1">
        <Button size="icon" variant="ghost" aria-label="Mes anterior" onClick={() => setYm(shiftMonth(ym, -1))}><ChevronLeft /></Button>
        <h2 className="truncate text-sm font-semibold capitalize">{monthName}</h2>
        <Button size="icon" variant="ghost" aria-label="Mes siguiente" onClick={() => setYm(shiftMonth(ym, 1))}><ChevronRight /></Button>
        <Button variant="link" size="sm" className="px-1" onClick={() => { setYm(monthKey(new Date())); setSelected(today); }}>Hoy</Button>
      </div>
      <Button className="shrink-0" onClick={() => setForm(emptyClosure(selected))}><Plus />Crear cierre</Button>
    </div>
    {isError && <p role="alert" className="mb-3 text-destructive">No se pudieron cargar los cierres.</p>}
    <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg border border-border bg-border">
      {weekDayLabels(weekStartsOn).map(d => <div key={d} className="bg-background py-1.5 text-center text-xs font-medium text-muted-foreground">{d}</div>)}
      {monthCells(ym, weekStartsOn).map((day, i) => {
        if (!day) return <div key={`gap-${i}`} className="bg-background" />;
        const state = dayClosure(events, day); const sel = day === selected;
        return <button key={day} type="button" aria-pressed={sel} onClick={() => setSelected(day)}
          aria-label={`${new Date(`${day}T00:00:00`).toLocaleDateString("es-ES", { dateStyle: "full" })}${state === "closed" ? ", gimnasio cerrado" : state === "holiday" ? ", vacaciones" : ""}`}
          className={cn("flex min-h-14 flex-col items-start gap-0.5 px-1.5 py-1.5 text-left transition-colors sm:min-h-16 sm:px-2", state === "closed" ? "bg-warning/20 text-warning hover:bg-warning/30" : "bg-background hover:bg-accent", sel && "ring-2 ring-inset ring-primary")}>
          <span className={cn("text-sm font-bold", day === today && "rounded-full bg-primary px-1.5 text-primary-foreground")}>{Number(day.slice(8))}</span>
          {state === "closed" && <span className="text-[10px] leading-tight">Cerrado</span>}
          {state === "holiday" && <span className="text-[10px] leading-tight text-muted-foreground">Vacaciones</span>}
        </button>;
      })}
    </div>
    <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"><span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded-sm bg-warning/40" />Gimnasio cerrado</span><span>«Vacaciones» es informativo y no cancela clases</span></div>

    <section className="mt-5">
      <h2 className="mb-2 font-semibold capitalize">{new Date(`${selected}T00:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" })}</h2>
      {onDay.length ? <div className="space-y-3">{onDay.map(e => row(e, true))}</div> : <p className="text-sm text-muted-foreground">Sin cierres este día. Pulsa «Crear cierre» para añadir uno en esta fecha.</p>}
    </section>

    <section className="mt-8">
      <h2 className="mb-3 font-semibold">Todos los cierres</h2>
      {isLoading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {!isLoading && !list.length && <p className="text-sm text-muted-foreground">No hay vacaciones ni cierres registrados.</p>}
      <div className="space-y-3">{list.map(e => row(e))}</div>
    </section>

    <Dialog open={!!form} onOpenChange={o => { if (!o) setForm(null); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>Crear cierre</DialogTitle><DialogDescription>Marca los días en que el gimnasio cierra o está de vacaciones.</DialogDescription></DialogHeader>
        {form && <form className="grid gap-3 sm:grid-cols-2" onSubmit={e => { e.preventDefault(); add.mutate(form); }}>
          <label className="text-sm">Título<Input value={form.title} maxLength={120} placeholder="Festivo, obras, vacaciones…" onChange={e => setForm({ ...form, title: e.target.value })} /></label>
          <label className="text-sm">Tipo<Select value={form.kind} onValueChange={v => setForm({ ...form, kind: v })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="closure">Cierre</SelectItem><SelectItem value="holiday">Vacaciones</SelectItem></SelectContent></Select></label>
          <label className="text-sm">Desde<Input type="datetime-local" value={form.starts_at} onChange={e => setForm({ ...form, starts_at: e.target.value })} /></label>
          <label className="text-sm">Hasta<Input type="datetime-local" value={form.ends_at} onChange={e => setForm({ ...form, ends_at: e.target.value })} /></label>
          <label className="text-sm sm:col-span-2">Información para los socios<Input value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></label>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><Switch checked={form.blocks_classes} onCheckedChange={v => setForm({ ...form, blocks_classes: v })} />Gimnasio cerrado · cancelar clases del periodo</label>
          {form.blocks_classes && <p className="text-xs text-warning sm:col-span-2">Las clases existentes del periodo se cancelarán; al eliminar el cierre no se reactivan automáticamente.</p>}
          {plans.length > 0 && <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">Cuotas que pueden entrar durante el cierre</legend>
            <p className="mb-2 text-xs text-muted-foreground">Informativo: los socios lo verán en el calendario. No cambia las clases ni las reservas.</p>
            <div className="grid gap-2 sm:grid-cols-2">{plans.map(p => <label key={p.id} className="flex items-center gap-2 text-sm"><Checkbox checked={form.open_plan_ids.includes(p.id)} onCheckedChange={v => setForm({ ...form, open_plan_ids: v === true ? [...form.open_plan_ids, p.id] : form.open_plan_ids.filter(x => x !== p.id) })} /><span className="min-w-0 truncate">{p.name}</span></label>)}</div>
          </fieldset>}
          <DialogFooter className="sm:col-span-2"><Button type="button" variant="ghost" onClick={() => setForm(null)}>Cancelar</Button><Button type="submit" disabled={add.isPending}>{add.isPending ? "Guardando…" : "Guardar cierre"}</Button></DialogFooter>
        </form>}
      </DialogContent>
    </Dialog>

    <AlertDialog open={!!removing} onOpenChange={o => { if (!o) setRemoving(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>¿Eliminar «{removing?.title}»?</AlertDialogTitle><AlertDialogDescription>El gimnasio volverá a aparecer abierto esos días. Las clases que se cancelaron por este cierre no se reactivan solas.</AlertDialogDescription></AlertDialogHeader>
        <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction disabled={remove.isPending} onClick={e => { e.preventDefault(); if (removing) remove.mutate(removing.id); }}>Eliminar</AlertDialogAction></AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </AppShell>;
}
