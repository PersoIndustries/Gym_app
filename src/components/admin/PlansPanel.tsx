import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { InfoHelp } from "@/components/InfoHelp";
import { activitiesQuery, plansQuery, savePlan, deletePlan, invitesQuery } from "@/lib/data/gym";
import { InviteQr } from "@/components/InviteQr";
import { parsePlanValues } from "@/lib/access/plan-values";
import { useSession } from "@/lib/auth/session";
import { WEEKDAYS } from "@/lib/data/box";
import type { FacilityWindow } from "@/lib/access/membership";
import { expandGroups, groupWindows, type WindowGroup } from "@/lib/access/window-groups";

const PRESETS = [{ label: "L a V", days: [1, 2, 3, 4, 5] }, { label: "Fin de semana", days: [6, 0] }, { label: "Todos", days: [1, 2, 3, 4, 5, 6, 0] }];
const days = [1, 2, 3, 4, 5, 6, 0];
const blank = { name: "", price: "0", weekdays: [1, 2, 3, 4, 5], activities: [] as string[], limit: "", monthly: "", classes: true, booking: true, trial: false, trialLimit: "", windows: [] as WindowGroup[] };

export function PlansPanel() {
  const { tenantId, can } = useSession();
  const qc = useQueryClient();
  const canPlans = can("plans.manage");
  const canInvites = can("invites.manage");
  const { data: plans = [], isLoading, isError } = useQuery(plansQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: invites = [] } = useQuery({ ...invitesQuery(tenantId), enabled: !!tenantId && canInvites });
  const [open, setOpen] = useState(false);
  const [id, setId] = useState<string | null>(null);
  const [f, setF] = useState(blank);
  const inv = () => { qc.invalidateQueries({ queryKey: ["plans"] }); qc.invalidateQueries({ queryKey: ["my-plan"] }); };
  const save = useMutation({
    mutationFn: async () => {
      if (!tenantId || !canPlans) throw new Error("No tienes permiso para editar cuotas");
      if (!f.name.trim()) throw new Error("Introduce un nombre para la cuota");
      if (f.trial && !f.trialLimit.trim()) throw new Error("Introduce el total de clases de prueba");
      const values = parsePlanValues(f.price, f.limit, f.trial ? f.trialLimit : "", f.monthly);
      if (f.windows.some((w) => !w.days.length)) throw new Error("Selecciona al menos un día en cada franja");
      if (f.windows.some((w) => !w.from || !w.to || w.from >= w.to)) throw new Error("La hora final debe ser posterior al inicio");
      await savePlan(tenantId, id, { ...values, name: f.name.trim(), classes_enabled: f.classes, facility_booking_enabled: f.booking, allowed_weekdays: f.weekdays, allowed_activity_type_ids: f.activities, facility_windows: expandGroups(f.windows).map((w) => ({ ...w })) });
    },
    onSuccess: () => { setOpen(false); inv(); toast.success("Cuota guardada"); },
    onError: (e) => toast.error(e && typeof e === "object" && "message" in e ? String(e.message) : "No se pudo guardar"),
  });
  const remove = useMutation({ mutationFn: deletePlan, onSuccess: inv, onError: () => toast.error("No se puede borrar una cuota asignada a socios") });

  return (
    <div>
      {canPlans && (
        <div className="mb-4 flex justify-end">
          <Button size="sm" onClick={() => { setId(null); setF(blank); setOpen(true); }}><Plus />Nueva cuota</Button>
        </div>
      )}
      {isLoading && <p className="text-muted-foreground">Cargando cuotas…</p>}
      {isError && <p role="alert" className="text-destructive">No se pudieron cargar las cuotas.</p>}
      {!isLoading && !plans.length && <p className="py-8 text-muted-foreground">Aún no hay cuotas configuradas.</p>}
      <div className="grid gap-3 md:grid-cols-2">{plans.map((p) => (
        <article key={p.id} className="rounded-lg border border-border bg-card p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="min-w-0 break-words text-xl font-bold">{p.name}</h2>
            {canPlans && (
              <div className="flex shrink-0 gap-1">
                <Button size="icon" variant="ghost" aria-label={`Editar ${p.name}`} onClick={() => {
                  setId(p.id);
                  setF({
                    name: p.name,
                    price: String(p.price_cents / 100),
                    weekdays: p.allowed_weekdays,
                    activities: p.allowed_activity_type_ids,
                    limit: p.weekly_class_limit === null ? "" : String(p.weekly_class_limit),
                    monthly: p.monthly_class_limit === null ? "" : String(p.monthly_class_limit),
                    classes: p.classes_enabled,
                    booking: p.facility_booking_enabled,
                    trial: p.trial_class_limit !== null,
                    trialLimit: p.trial_class_limit === null ? "" : String(p.trial_class_limit),
                    windows: groupWindows(Array.isArray(p.facility_windows) ? p.facility_windows as unknown as FacilityWindow[] : []),
                  });
                  setOpen(true);
                }}><Pencil /></Button>
                <Button size="icon" variant="ghost" aria-label={`Borrar ${p.name}`} onClick={() => confirm("¿Borrar cuota? Si tiene socios asignados no se podrá borrar.") && remove.mutate(p.id)}><Trash2 /></Button>
              </div>
            )}
          </div>
          <p className="mt-1 text-2xl text-primary">{(p.price_cents / 100).toLocaleString("es-ES", { style: "currency", currency: "EUR" })}<span className="text-sm text-muted-foreground"> / mes</span></p>
          <div className="mt-4 border-t border-border pt-3">
            <h3 className="text-xs font-semibold text-muted-foreground">CLASES</h3>
            <p className="mt-2 text-sm">{!p.classes_enabled ? "No permitidas" : p.weekly_class_limit === 0 ? "0 clases por semana" : p.weekly_class_limit === null ? "Sin límite semanal" : `${p.weekly_class_limit} clases / semana`}</p>
            {p.classes_enabled && <p className="mt-1 text-sm">{p.monthly_class_limit === null ? "Sin límite mensual" : `Máximo ${p.monthly_class_limit} clases / mes`}</p>}
            {p.classes_enabled && (
              <>
                <p className="mt-1 text-xs text-muted-foreground">{p.allowed_weekdays.length ? days.filter((d) => p.allowed_weekdays.includes(d)).map((d) => WEEKDAYS[d]).join(" · ") : "Sin días de clases"}</p>
                <p className="mt-1 text-xs text-muted-foreground">{p.allowed_activity_type_ids.length ? p.allowed_activity_type_ids.map((a) => activities.find((x) => x.id === a)?.name ?? "Actividad").join(", ") : "Todas las actividades"}</p>
                {p.trial_class_limit !== null && <p className="mt-2 text-sm text-primary">Bono de prueba: {p.trial_class_limit} clases en total</p>}
              </>
            )}
          </div>
          {canInvites && (
            <div className="mt-4 border-t border-border pt-3">
              <h3 className="text-xs font-semibold text-muted-foreground">CÓDIGOS QR DE ENTRADA</h3>
              {invites.filter((i) => i.membership_plan_id === p.id).length ? (
                <div className="mt-1 flex flex-wrap items-center gap-2">{invites.filter((i) => i.membership_plan_id === p.id).map((i) => <span key={i.id} className="flex items-center gap-1 font-mono text-sm text-primary">{i.code}<InviteQr code={i.code} planName={p.name} /></span>)}</div>
              ) : (
                <p className="mt-1 text-sm text-muted-foreground">Sin códigos. Créalos en Códigos de acceso.</p>
              )}
            </div>
          )}
          <div className="mt-4 border-t border-border pt-3">
            <h3 className="text-xs font-semibold text-muted-foreground">ACCESO A INSTALACIONES</h3>
            {Array.isArray(p.facility_windows) && p.facility_windows.length ? (p.facility_windows as unknown as FacilityWindow[]).map((w, i) => <p key={i} className="mt-1 text-sm">{WEEKDAYS[w.weekday]} · {w.from}–{w.to}</p>) : <p className="mt-1 text-sm text-muted-foreground">Sin acceso a instalaciones</p>}
            <p className="mt-2 text-xs text-muted-foreground">{p.facility_booking_enabled ? "Reservas permitidas dentro de las franjas" : "Reservas no permitidas"}</p>
          </div>
        </article>
      ))}</div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader><DialogTitle>{id ? "Editar cuota" : "Nueva cuota"}</DialogTitle></DialogHeader>
          <div className="space-y-5">
            <label className="block text-sm">Nombre<Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <div>
              <div className="flex items-center gap-1"><span className="text-sm">Precio mensual (€)</span><InfoHelp label="Precio mensual">Puede ser 0 € para una cuota gratuita o de prueba. Este importe define la cuota; no activa un cobro automático.</InfoHelp></div>
              <Input aria-label="Precio mensual (€)" type="number" min="0" step="0.01" value={f.price} onChange={(e) => setF({ ...f, price: e.target.value })} />
            </div>
            <section className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between"><h3 className="font-semibold">Clases</h3><InfoHelp label="Clases y acceso">Los días de clases son independientes de los días de acceso a instalaciones. Desactivar clases impide apuntarse a clases y actividades dirigidas.</InfoHelp></div>
              <label className="flex items-center gap-2 text-sm"><Checkbox checked={f.classes} onCheckedChange={(v) => setF({ ...f, classes: v === true })} />Permitir participar en clases</label>
              {f.classes && (
                <>
                  <div className="flex items-center gap-1"><span className="text-sm">Máximo de clases por semana</span><InfoHelp label="Límite semanal">Vacío significa sin límite; 0 no permite ninguna clase. Voy, Dudas y la lista de espera reservan una clase del límite. No voy y las clases canceladas no cuentan.</InfoHelp></div>
                  <Input aria-label="Máximo de clases por semana" type="number" min="0" step="1" placeholder="Sin límite" value={f.limit} onChange={(e) => setF({ ...f, limit: e.target.value })} />
                  <div className="flex items-center gap-1"><span className="text-sm">Máximo de clases al mes</span><InfoHelp label="Límite mensual">Vacío significa sin límite. Se cuenta por mes natural: del día 1 al último día. Cada reserva y cada lista de espera gasta una clase, también si luego el socio no viene. «No voy» y las clases canceladas devuelven la clase. Si además hay límite semanal, se aplican los dos.</InfoHelp></div>
                  <Input aria-label="Máximo de clases al mes" type="number" min="0" step="1" placeholder="Sin límite" value={f.monthly} onChange={(e) => setF({ ...f, monthly: e.target.value })} />
                  <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><Checkbox checked={f.trial} onCheckedChange={(v) => setF({ ...f, trial: v === true })} />Bono de clases de prueba</label><InfoHelp label="Bono de prueba">Es un máximo total, no se renueva cada semana. Cuenta las clases desde la fecha de inicio de la cuota, incluidas las ya realizadas y las reservas futuras. No voy y las clases canceladas liberan el bono. El límite semanal también se aplica.</InfoHelp></div>
                  {f.trial && <label className="block text-sm">Total de clases de prueba<Input type="number" min="0" step="1" value={f.trialLimit} onChange={(e) => setF({ ...f, trialLimit: e.target.value })} /></label>}
                  <h4 className="text-sm font-medium">Días de clases</h4>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">{days.map((d) => <label key={d} className="flex items-center gap-2 text-sm"><Checkbox checked={f.weekdays.includes(d)} onCheckedChange={(v) => setF({ ...f, weekdays: v === true ? [...f.weekdays, d] : f.weekdays.filter((x) => x !== d) })} />{WEEKDAYS[d]}</label>)}</div>
                  <div className="flex items-center gap-1"><h4 className="text-sm font-medium">Actividades incluidas</h4><InfoHelp label="Actividades incluidas">Sin selección se incluyen todas las actividades. Marca actividades concretas para restringir la cuota.</InfoHelp></div>
                  <div className="flex flex-wrap gap-3">{activities.map((a) => <label key={a.id} className="flex items-center gap-2 text-sm"><Checkbox checked={f.activities.includes(a.id)} onCheckedChange={(v) => setF({ ...f, activities: v === true ? [...f.activities, a.id] : f.activities.filter((x) => x !== a.id) })} />{a.name}</label>)}</div>
                </>
              )}
            </section>
            <section className="space-y-3 border-t border-border pt-4">
              <div className="flex items-center justify-between"><h3 className="font-semibold">Acceso a instalaciones</h3><InfoHelp label="Acceso a instalaciones">Cada franja define un día y unas horas para acceder al gimnasio. Por ejemplo, sábado de 08:00 a 12:00, sin incluir clases del sábado. Sin franjas no hay acceso a instalaciones. No controla puertas ni tornos físicos.</InfoHelp></div>
              <div className="flex items-center gap-1"><label className="flex items-center gap-2 text-sm"><Checkbox checked={f.booking} onCheckedChange={(v) => setF({ ...f, booking: v === true })} />Permitir reservar instalaciones</label><InfoHelp label="Permiso de reserva">Acceder no equivale a reservar. Esta opción permite solicitar un espacio únicamente dentro de las franjas de acceso, si el gimnasio tiene activadas las reservas y hay disponibilidad.</InfoHelp></div>
              <div className="flex items-center justify-between"><h4 className="text-sm font-medium">Días y franjas de acceso</h4><Button size="sm" variant="outline" onClick={() => setF({ ...f, windows: [...f.windows, { days: [1, 2, 3, 4, 5], from: "08:00", to: "21:00" }] })}><Plus />Franja</Button></div>
              {f.windows.map((w, i) => {
                const upd = (x: Partial<WindowGroup>) => setF({ ...f, windows: f.windows.map((y, j) => (j === i ? { ...y, ...x } : y)) });
                return (
                  <div key={i} className="space-y-2 rounded-md border border-border p-3">
                    <div className="flex flex-wrap items-center gap-1">{days.map((d) => { const on = w.days.includes(d); return <Button key={d} type="button" size="sm" variant={on ? "default" : "outline"} className="h-8 w-9 px-0" aria-pressed={on} aria-label={WEEKDAYS[d]} onClick={() => upd({ days: on ? w.days.filter((x) => x !== d) : [...w.days, d] })}>{"DLMXJVS"[d]}</Button>; })}</div>
                    <div className="flex flex-wrap gap-1">{PRESETS.map((pr) => <Button key={pr.label} type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => upd({ days: [...pr.days] })}>{pr.label}</Button>)}</div>
                    <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-2">
                      <label className="min-w-0 text-xs">Desde<Input className="min-w-0" type="time" value={w.from} onChange={(e) => upd({ from: e.target.value })} /></label>
                      <label className="min-w-0 text-xs">Hasta<Input className="min-w-0" type="time" value={w.to} onChange={(e) => upd({ to: e.target.value })} /></label>
                      <Button size="icon" variant="ghost" aria-label="Quitar franja" onClick={() => setF({ ...f, windows: f.windows.filter((_, j) => j !== i) })}><Trash2 /></Button>
                    </div>
                  </div>
                );
              })}
            </section>
          </div>
          <DialogFooter><Button disabled={save.isPending} onClick={() => save.mutate()}>Guardar cuota</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
