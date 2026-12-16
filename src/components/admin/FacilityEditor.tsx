import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { CalendarDays, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { saveFacility, type Facility } from "@/lib/data/facilities";

const error = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));

function isReservable(f: Facility) {
  return f.reservable ?? !f.internal;
}

export function FacilityEditor({
  tenant,
  facility,
  onDone,
  trigger,
}: {
  tenant: string;
  facility?: Facility;
  onDone: () => void;
  trigger?: "button" | "icon" | "none";
}) {
  const [open, setOpen] = useState(false);
  const reservableDefault = facility ? isReservable(facility) : false;
  const [f, setF] = useState({
    name: facility?.name ?? "",
    kind: facility?.kind ?? "other",
    slot_minutes: facility?.slot_minutes ?? 60,
    approval_required: facility?.approval_required ?? false,
    opens_at: facility?.opens_at.slice(0, 5) ?? "07:00",
    closes_at: facility?.closes_at.slice(0, 5) ?? "22:00",
    active: facility?.active ?? reservableDefault,
    reservable: reservableDefault,
  });

  const reset = () => {
    const r = facility ? isReservable(facility) : false;
    setF({
      name: facility?.name ?? "",
      kind: facility?.kind ?? "other",
      slot_minutes: facility?.slot_minutes ?? 60,
      approval_required: facility?.approval_required ?? false,
      opens_at: facility?.opens_at.slice(0, 5) ?? "07:00",
      closes_at: facility?.closes_at.slice(0, 5) ?? "22:00",
      active: facility?.active ?? r,
      reservable: r,
    });
  };

  const save = useMutation({
    mutationFn: () => saveFacility(tenant, facility?.id ?? null, {
      ...f,
      active: f.reservable ? f.active : false,
    }),
    onSuccess: () => { onDone(); setOpen(false); toast.success("Espacio guardado"); },
    onError: error,
  });

  const mode = trigger ?? (facility ? "icon" : "button");

  return (
    <>
      {mode === "button" && (
        <Button variant="outline" size="sm" onClick={() => { reset(); setOpen(true); }}>
          <Plus className="mr-1 h-4 w-4" />Espacio
        </Button>
      )}
      {mode === "icon" && (
        <Button variant="outline" size="icon" title="Editar espacio" onClick={() => { reset(); setOpen(true); }}>
          <Pencil className="h-4 w-4" />
        </Button>
      )}
      <Dialog open={open} onOpenChange={(o) => { setOpen(o); if (o) reset(); }}>
        <DialogContent>
          <DialogHeader><DialogTitle>{facility ? "Editar espacio" : "Nuevo espacio"}</DialogTitle></DialogHeader>
          <label className="text-sm">Nombre<Input placeholder="Box principal, sauna, pista de pádel…" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label className="text-sm">Tipo
            <Select value={f.kind} onValueChange={(kind) => setF({ ...f, kind })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="other">Sala / otro</SelectItem>
                <SelectItem value="sauna">Sauna</SelectItem>
                <SelectItem value="padel">Pista de pádel</SelectItem>
              </SelectContent>
            </Select>
          </label>
          <label className="flex justify-between gap-3 text-sm">
            Reservable por socios
            <Switch
              checked={f.reservable}
              onCheckedChange={(reservable) => setF({ ...f, reservable, active: reservable ? (f.active || true) : false })}
            />
          </label>
          <p className="text-xs text-muted-foreground">Cualquier espacio puede usarse para clases. Si es reservable, los socios pueden pedir franjas (las clases bloquean esas horas).</p>
          {f.reservable && (
            <>
              <label className="text-sm">Minutos por reserva<Input type="number" min="5" value={f.slot_minutes} onChange={(e) => setF({ ...f, slot_minutes: Number(e.target.value) })} /></label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm">Apertura<Input type="time" value={f.opens_at} onChange={(e) => setF({ ...f, opens_at: e.target.value })} /></label>
                <label className="text-sm">Cierre<Input type="time" value={f.closes_at} onChange={(e) => setF({ ...f, closes_at: e.target.value })} /></label>
              </div>
              <label className="flex justify-between gap-3 text-sm">Requiere aprobación manual<Switch checked={f.approval_required} onCheckedChange={(approval_required) => setF({ ...f, approval_required })} /></label>
              <label className="flex justify-between gap-3 text-sm">Visible para socios<Switch checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} /></label>
            </>
          )}
          <Button disabled={save.isPending || !f.name.trim()} onClick={() => save.mutate()}>
            <CalendarDays className="mr-2 h-4 w-4" />Guardar espacio
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
