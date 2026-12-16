import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { InfoHelp } from "@/components/InfoHelp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession, isBoxStaff } from "@/lib/auth/session";
import { facilitiesQuery, reservationsQuery, availabilityQuery, requestFacility, changeReservation } from "@/lib/data/facilities";
import { eventsQuery, membersQuery, myPlanQuery } from "@/lib/data/gym";
import { canReserveFacility } from "@/lib/access/membership";
import { facilitySlots, overlaps } from "@/lib/access/facility-slots";
import { settingsQuery } from "@/lib/data/box";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/spaces")({
  head: pageHead("Espacios y reservas", "Reserva sauna, pistas y espacios de tu gimnasio en Meowscle."),
  component: Spaces,
});

const STATUS: Record<string, string> = {
  booked: "Confirmada",
  pending: "Pendiente de aprobación",
  cancelled: "Cancelada",
  rejected: "Rechazada",
  class: "Clase",
};
const error = (e: unknown) => toast.error(e instanceof Error ? e.message : String(e));

function isReservable(f: { reservable?: boolean; internal: boolean; active: boolean }) {
  return (f.reservable ?? !f.internal) && f.active;
}

function Spaces() {
  const { tenantId, role, user, can } = useSession();
  const staff = isBoxStaff(role);
  const canManageFacilities = can("facilities.manage");
  const canApproveFacilities = can("facilities.approve");
  const qc = useQueryClient();
  const [selected, setSelected] = useState("");
  const [day, setDay] = useState(new Date().toLocaleDateString("sv-SE"));
  const { data: allFacilities = [], isError } = useQuery(facilitiesQuery(tenantId));
  const facilities = allFacilities.filter(isReservable);
  const facility = facilities.find((f) => f.id === selected) ?? facilities[0];
  const { data: reservations = [] } = useQuery(reservationsQuery(tenantId));
  const { data: busy = [] } = useQuery(availabilityQuery(facility?.id ?? "", day));
  const { data: events = [] } = useQuery(eventsQuery(tenantId));
  const { data: members } = useQuery({ ...membersQuery(tenantId), enabled: staff });
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ["facilities"] });
    qc.invalidateQueries({ queryKey: ["reservations"] });
    qc.invalidateQueries({ queryKey: ["availability"] });
  };
  const book = useMutation({
    mutationFn: (start: string) => {
      if (!facility) throw new Error("Selecciona un espacio");
      return requestFacility(facility.id, start);
    },
    onSuccess: () => {
      refresh();
      toast.success(facility?.approval_required ? "Solicitud enviada" : "Reserva confirmada");
    },
    onError: error,
  });
  const change = useMutation({
    mutationFn: (v: { id: string; status: string }) => changeReservation(v.id, v.status),
    onSuccess: refresh,
    onError: error,
  });
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const { data: plan } = useQuery(myPlanQuery(tenantId, user?.id));
  if (settings && !settings.facilities_enabled && !staff) {
    return <AppShell title="Espacios y reservas"><p className="text-sm text-muted-foreground">Tu gimnasio no tiene activadas las reservas de instalaciones.</p></AppShell>;
  }
  const slots = facility ? facilitySlots(day, facility.opens_at, facility.closes_at, facility.slot_minutes) : [];
  const staffReservations = canApproveFacilities || canManageFacilities;
  return (
    <AppShell
      title="Espacios y reservas"
      action={canManageFacilities ? <Button variant="outline" size="sm" asChild><Link to="/admin/spaces">Gestionar</Link></Button> : undefined}
    >
      {staff && settings && !settings.facilities_enabled && (
        <p className="mb-4 rounded-md border border-warning/50 bg-warning/10 p-3 text-sm text-warning">
          Las reservas están desactivadas: los socios no ven esta sección. Actívalas en Gestión → Espacios → Ajustes.
        </p>
      )}
      {isError && <p role="alert" className="text-destructive">No se pudieron cargar los espacios.</p>}
      {!plan && <p className="mb-3 text-sm text-warning">Sin cuota activa: solicita una cuota al gimnasio para reservar.</p>}
      {plan?.facility_booking_enabled === false && (
        <p className="mb-3 text-sm text-muted-foreground">
          Tu cuota permite acceso según sus franjas, pero no reservar espacios.
          <InfoHelp label="Acceso y reservas">El permiso de entrar al gimnasio es distinto del permiso de reservar una instalación. Consulta con el admin para cambiar tu cuota.</InfoHelp>
        </p>
      )}
      <section className="border-b border-border pb-6">
        <div className="flex flex-wrap gap-3">
          <label className="min-w-0 flex-1 text-sm">Espacio
            <Select value={facility?.id ?? ""} onValueChange={setSelected}>
              <SelectTrigger className="mt-1"><SelectValue placeholder="Seleccionar espacio" /></SelectTrigger>
              <SelectContent>{facilities.map((f) => <SelectItem key={f.id} value={f.id}>{f.name}</SelectItem>)}</SelectContent>
            </Select>
          </label>
          <label className="text-sm">Día
            <Input className="mt-1" type="date" min={new Date().toLocaleDateString("sv-SE")} value={day} onChange={(e) => setDay(e.target.value)} />
          </label>
        </div>
        {facility && (
          <>
            <div className="my-4">
              <p className="text-sm text-muted-foreground">{facility.slot_minutes} min · {facility.approval_required ? "Aprobación del gimnasio" : "Confirmación automática"}</p>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {slots.map((s) => {
                const closed = overlaps(s.start, s.end, events.filter((e) => e.blocks_classes));
                const occupied = overlaps(s.start, s.end, busy);
                const classBusy = busy.some((b) => b.status === "class" && new Date(b.starts_at).getTime() < new Date(s.end).getTime() && new Date(b.ends_at).getTime() > new Date(s.start).getTime());
                const past = new Date(s.start) <= new Date();
                const allowed = canReserveFacility(plan ?? null, new Date(s.start), new Date(s.end));
                return (
                  <Button key={s.start} variant="outline" className="h-auto flex-col gap-1 py-3" disabled={occupied || closed || past || book.isPending || !allowed} onClick={() => book.mutate(s.start)}>
                    <span>{s.label}</span>
                    <span className="text-xs text-muted-foreground">
                      {closed ? "Gimnasio cerrado" : classBusy ? "Clase" : occupied ? "Ocupado" : past ? "Finalizado" : !allowed ? "Fuera de cuota" : "Disponible"}
                    </span>
                  </Button>
                );
              })}
            </div>
          </>
        )}
        {!facilities.length && <p className="mt-5 text-sm text-muted-foreground">No hay espacios configurados.</p>}
      </section>
      <h2 className="mt-6 mb-3 font-semibold">{staffReservations ? "Reservas del gimnasio" : "Mis reservas"}</h2>
      <div className="space-y-2">
        {reservations.filter((r) => staffReservations || r.user_id === user?.id).map((r) => (
          <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-4">
            <div>
              <p className="font-medium">{facilities.find((f) => f.id === r.facility_id)?.name ?? allFacilities.find((f) => f.id === r.facility_id)?.name ?? "Espacio"}</p>
              <p className="text-sm text-muted-foreground">{new Date(r.starts_at).toLocaleString("es-ES")}–{new Date(r.ends_at).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" })}</p>
              {staffReservations && <p className="text-sm">{members?.profiles.find((p) => p.id === r.user_id)?.full_name ?? "Socio"}</p>}
              <p className={r.status === "booked" ? "text-sm text-success" : r.status === "pending" ? "text-sm text-warning" : "text-sm text-muted-foreground"}>{STATUS[r.status] ?? r.status}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {canApproveFacilities && r.status === "pending" && (
                <>
                  <Button size="sm" disabled={change.isPending} onClick={() => change.mutate({ id: r.id, status: "booked" })}>Aceptar</Button>
                  <Button size="sm" variant="outline" disabled={change.isPending} onClick={() => change.mutate({ id: r.id, status: "rejected" })}>Rechazar</Button>
                </>
              )}
              {["pending", "booked"].includes(r.status) && new Date(r.starts_at) > new Date() && (r.user_id === user?.id || canApproveFacilities || canManageFacilities) && (
                <Button size="sm" variant="ghost" disabled={change.isPending} onClick={() => confirm("¿Cancelar esta reserva?") && change.mutate({ id: r.id, status: "cancelled" })}>Cancelar</Button>
              )}
            </div>
          </div>
        ))}
        {!reservations.length && <p className="text-sm text-muted-foreground">No hay reservas.</p>}
      </div>
    </AppShell>
  );
}
