import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { ActivityMark } from "@/components/ActivityMark";
import { FacilityEditor } from "@/components/admin/FacilityEditor";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth/session";
import { settingsQuery } from "@/lib/data/box";
import { facilitiesQuery } from "@/lib/data/facilities";
import { activitiesQuery } from "@/lib/data/gym";
import { setFacilitiesEnabled } from "@/lib/data/levels";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

const TABS = ["espacios", "ajustes"] as const;
type Tab = (typeof TABS)[number];
type Search = { tab?: string };

export const Route = createFileRoute("/_authenticated/admin/spaces")({
  validateSearch: (s: Record<string, unknown>): Search => (typeof s["tab"] === "string" ? { tab: s["tab"] } : {}),
  head: pageHead("Espacios", "Salas, pistas y reservas del box."),
  component: AdminSpaces,
});

function isReservable(f: { reservable?: boolean; internal: boolean }) {
  return f.reservable ?? !f.internal;
}

function AdminSpaces() {
  const { tenantId, can } = useSession();
  const qc = useQueryClient();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const canManageRooms = can("rooms.manage");
  const canManageFacilities = can("facilities.manage");
  const canManage = canManageRooms || canManageFacilities;
  const canSettings = can("settings.manage");
  const available = [
    ...(canManage || can("rooms.view") || can("facilities.approve") ? (["espacios"] as const) : []),
    ...(canManageRooms || canSettings ? (["ajustes"] as const) : []),
  ];
  const tab: Tab = available.includes(search.tab as Tab) ? (search.tab as Tab) : (available[0] ?? "espacios");
  const { data: facilities = [], isError } = useQuery(facilitiesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const [activityQ, setActivityQ] = useState("");
  const activityMatches = activities.filter((a) => a.name.toLowerCase().includes(activityQ.trim().toLowerCase()));
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["facilities", tenantId] });
    void qc.invalidateQueries({ queryKey: ["activities", tenantId] });
    void qc.invalidateQueries({ queryKey: ["settings"] });
  };
  const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");
  const remove = useMutation({
    mutationFn: async (id: string) => {
      if (!tenantId) throw new Error("No hay box activo");
      const a = await supabase.from("activity_types").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
      if (a.error) throw a.error;
      const t = await supabase.from("class_templates").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
      if (t.error) throw t.error;
      const c = await supabase.from("classes").update({ facility_id: null }).eq("tenant_id", tenantId).eq("facility_id", id);
      if (c.error) throw c.error;
      const d = await supabase.from("facilities").delete().eq("id", id).eq("tenant_id", tenantId);
      if (d.error) throw d.error;
    },
    onSuccess: () => { refresh(); toast.success("Espacio eliminado"); },
    onError: err,
  });
  const setDefault = useMutation({
    mutationFn: async (v: { activity: string; room: string | null }) => {
      const r = await supabase.from("activity_types").update({ facility_id: v.room }).eq("id", v.activity);
      if (r.error) throw r.error;
    },
    onSuccess: refresh,
    onError: err,
  });
  const toggleFacilities = useMutation({
    mutationFn: (v: boolean) => setFacilitiesEnabled(tenantId!, v),
    onSuccess: () => { refresh(); toast.success("Ajuste guardado"); },
    onError: err,
  });

  if (!available.length) {
    return <AppShell title="Espacios"><p className="text-sm text-muted-foreground">No tienes permiso para gestionar espacios.</p></AppShell>;
  }

  return (
    <AppShell title="Espacios" action={canManage && tenantId ? <FacilityEditor tenant={tenantId} onDone={refresh} /> : undefined}>
      <Tabs value={tab} onValueChange={(v) => navigate({ search: { tab: v } })}>
        <TabsList className={cn("mb-5 grid w-full", available.length === 2 ? "grid-cols-2" : "grid-cols-1")}>
          {available.includes("espacios") && <TabsTrigger value="espacios">Espacios</TabsTrigger>}
          {available.includes("ajustes") && <TabsTrigger value="ajustes">Ajustes</TabsTrigger>}
        </TabsList>

        <TabsContent value="espacios" className="space-y-4">
          {isError && <p role="alert" className="text-destructive">No se pudieron cargar los espacios.</p>}
          <section className="rounded-xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Espacios del box</p>
            <p className="mt-1 text-2xl font-bold">{facilities.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">{facilities.filter(isReservable).length} reservables · {facilities.filter((f) => !isReservable(f)).length} solo clases</p>
          </section>
          {!facilities.length && <p className="text-sm text-muted-foreground">Todavía no hay espacios. Crea salas, pistas o saunas y decide si los socios pueden reservarlos.</p>}
          <div className="space-y-2">
            {facilities.map((f) => (
              <div key={f.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card p-3">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{f.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {isReservable(f) ? (f.active ? "Reservable" : "Reservable (oculto)") : "Solo clases"}
                    {isReservable(f) ? ` · ${f.slot_minutes} min · ${f.opens_at.slice(0, 5)}–${f.closes_at.slice(0, 5)}` : ""}
                  </p>
                </div>
                {canManage && tenantId && (
                  <>
                    <FacilityEditor tenant={tenantId} facility={f} onDone={refresh} />
                    <Button size="icon" variant="ghost" aria-label={`Eliminar ${f.name}`} disabled={remove.isPending} onClick={() => confirm(`¿Eliminar ${f.name}?`) && remove.mutate(f.id)}>
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </>
                )}
              </div>
            ))}
          </div>
        </TabsContent>

        <TabsContent value="ajustes" className="space-y-6">
          {canSettings && (
            <label className="flex items-start justify-between gap-4 rounded-lg border border-border bg-card p-4">
              <span>
                <span className="font-medium">Reservas de instalaciones activas</span>
                <span className="block text-sm text-muted-foreground">Si está apagado, los socios no ven «Espacios» ni pueden reservar. Tú puedes seguir configurándolos.</span>
              </span>
              <Switch checked={!!settings?.facilities_enabled} disabled={toggleFacilities.isPending} onCheckedChange={(v) => toggleFacilities.mutate(v)} />
            </label>
          )}
          {canManageRooms && (
            <div>
              <h2 className="mb-2 font-semibold">Espacio habitual por actividad</h2>
              <p className="mb-2 text-sm text-muted-foreground">Las clases nuevas de esa actividad se colocan en su espacio automáticamente.</p>
              {!facilities.length ? (
                <p className="text-sm text-muted-foreground">Crea al menos un espacio para asignarlo a las actividades.</p>
              ) : (
                <>
                  <Input className="mb-3" placeholder="Buscar actividad…" value={activityQ} onChange={(e) => setActivityQ(e.target.value)} aria-label="Buscar actividad" />
                  <div className="space-y-2">
                    {activityMatches.map((a) => (
                      <div key={a.id} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-3">
                        <span className="flex min-w-0 items-center gap-2 text-sm font-medium">
                          <ActivityMark url={a.logo_url} name={a.name} className="h-7 w-7 shrink-0" />
                          <span className="truncate">{a.name}</span>
                        </span>
                        <div className="w-44">
                          <Select value={a.facility_id ?? "none"} onValueChange={(v) => setDefault.mutate({ activity: a.id, room: v === "none" ? null : v })}>
                            <SelectTrigger aria-label={`Espacio de ${a.name}`}><SelectValue /></SelectTrigger>
                            <SelectContent>
                              <SelectItem value="none">Sin espacio</SelectItem>
                              {facilities.map((r) => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                            </SelectContent>
                          </Select>
                        </div>
                      </div>
                    ))}
                    {!activityMatches.length && <p className="py-3 text-sm text-muted-foreground">Ninguna actividad coincide con la búsqueda.</p>}
                  </div>
                </>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </AppShell>
  );
}
