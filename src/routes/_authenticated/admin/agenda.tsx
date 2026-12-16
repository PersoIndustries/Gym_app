import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, AlertTriangle } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { ActivityMark } from "@/components/ActivityMark";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/lib/auth/session";
import { EMPTY_COUNTS, classesQuery, normalizeWeekStartsOn, settingsQuery, weekRange } from "@/lib/data/box";
import { facilitiesQuery } from "@/lib/data/facilities";
import { activitiesQuery, coachesQuery } from "@/lib/data/gym";
import { coachLabel } from "@/lib/access/coach";
import { occupied } from "@/lib/access/attendance";
import { conflicts } from "@/lib/access/rooms";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/agenda")({
  head: pageHead("Agenda", "Clases por espacio del box."),
  component: Agenda,
});

const START_H = 6, END_H = 23, PX = 56;

function Agenda() {
  const { tenantId, can } = useSession();
  const canView = can("rooms.view") || can("rooms.manage");
  const [day, setDay] = useState(() => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; });
  const [coach, setCoach] = useState("all");
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const weekStartsOn = normalizeWeekStartsOn(settings?.week_starts_on);
  const offset = Math.floor((day.getTime() - weekRange(0, weekStartsOn).from.getTime()) / (7 * 864e5));
  const { data } = useQuery(classesQuery(tenantId, offset, weekStartsOn));
  const { data: facilities = [] } = useQuery(facilitiesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const list = useMemo(() => (data?.classes ?? []).filter((c) => new Date(c.starts_at).toDateString() === day.toDateString()), [data, day]);
  const clash = conflicts(list);
  const usedIds = new Set(list.map((c) => c.facility_id).filter(Boolean) as string[]);
  const displayCols = facilities.length <= 12
    ? [...facilities.map((r) => ({ id: r.id as string | null, name: r.name })), ...(list.some((c) => !c.facility_id) ? [{ id: null, name: "Sin espacio" }] : [])]
    : [
        ...facilities.filter((f) => usedIds.has(f.id)).map((r) => ({ id: r.id as string | null, name: r.name })),
        ...(list.some((c) => !c.facility_id) ? [{ id: null, name: "Sin espacio" }] : []),
      ];
  const move = (n: number) => setDay((d) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; });
  const top = (iso: string) => { const d = new Date(iso); return (d.getHours() + d.getMinutes() / 60 - START_H) * PX; };

  if (!canView) {
    return <AppShell title="Agenda"><p className="text-sm text-muted-foreground">No tienes permiso para ver la agenda.</p></AppShell>;
  }

  return (
    <AppShell title="Agenda">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Button size="icon" variant="outline" aria-label="Día anterior" onClick={() => move(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <p className="min-w-40 text-center font-semibold capitalize">{day.toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" })}</p>
        <Button size="icon" variant="outline" aria-label="Día siguiente" onClick={() => move(1)}><ChevronRight className="h-4 w-4" /></Button>
        <div className="ml-auto w-56">
          <Select value={coach} onValueChange={setCoach}>
            <SelectTrigger aria-label="Filtrar por profesor"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos los profesores</SelectItem>
              {coaches.map((p) => <SelectItem key={p.user_id} value={p.user_id}>{p.full_name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>
      {displayCols.length === 0 ? (
        <section className="rounded-xl border border-dashed border-border p-6 text-center">
          <p className="text-sm text-muted-foreground">El box aún no tiene espacios. Configúralos en Gestión → Espacios.</p>
          {can("rooms.manage") && <Button className="mt-3" variant="outline" asChild><Link to="/admin/spaces">Ir a espacios</Link></Button>}
        </section>
      ) : (
        <div className="scrollbar-none overflow-x-auto rounded-xl border border-border bg-card">
          <div className="flex min-w-max">
            <div className="sticky left-0 z-10 w-12 shrink-0 border-r border-border bg-card pt-9">
              {Array.from({ length: END_H - START_H }, (_, i) => (
                <div key={i} style={{ height: PX }} className="pr-1 text-right text-[10px] text-muted-foreground">{String(START_H + i).padStart(2, "0")}:00</div>
              ))}
            </div>
            {displayCols.map((col) => (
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
                        {bad && <span className="flex items-center gap-1 font-medium text-destructive"><AlertTriangle className="h-3 w-3" />{clash.room.has(c.id) ? "Espacio solapado" : "Profesor duplicado"}</span>}
                      </Link>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  );
}
