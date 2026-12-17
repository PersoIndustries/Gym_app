import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Download } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { InfoHelp } from "@/components/InfoHelp";
import { Kpi, SeriesChart } from "@/components/platform/MetricCharts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  asMonth, atRisk, attendedIn, busiestSlots, filterMembers, monthKey, monthLabel, quotaReached, repeatAbsent, roleLabel, shiftMonth, slotLabel, weakSlots,
  WEAK_OCCUPANCY, type GymMember, type GymMetrics, type MemberFilter,
} from "@/lib/access/gym-metrics";
import { attendancePct, occupancyPct } from "@/lib/access/usage-metrics";
import { useSession } from "@/lib/auth/session";
import { gymMetricsQuery } from "@/lib/data/gym";
import { deliverFile } from "@/lib/export/answers";
import { gymMetricsFileName, gymMetricsPdf, gymMetricsXlsx } from "@/lib/export/gym-metrics";
import { pageHead } from "@/lib/seo";

const TABS = ["resumen", "actividades", "socios", "horarios"] as const;
type Tab = (typeof TABS)[number];
const FILTERS: { key: MemberFilter; label: string }[] = [
  { key: "todos", label: "Todos" }, { key: "riesgo", label: "Sin venir este mes" }, { key: "ausencias", label: "Ausencias repetidas" }, { key: "tope", label: "Tope de cuota alcanzado" },
];
type Search = { month?: string; tab?: string; act?: string; show?: string };

export const Route = createFileRoute("/_authenticated/admin/metrics")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    for (const k of ["month", "tab", "act", "show"] as const) { const v = s[k]; if (typeof v === "string" && v) out[k] = v; }
    return out;
  },
  head: pageHead("Métricas", "Asistencia, socios y horarios del gimnasio por mes."),
  component: GymMetricsPage,
});

const n = (v: number) => v.toLocaleString("es-ES");
const pct = (v: number | null) => (v === null ? "—" : `${v} %`);
const dayText = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "Europe/Madrid" }) : "—");
const C = { a: "var(--chart-1)", b: "var(--chart-2)", c: "var(--chart-3)" };

function GymMetricsPage() {
  const { tenantId, tenantName, can, loading } = useSession();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const allowed = can("members.view_metrics");
  const month = asMonth(search.month, new Date());
  const tab: Tab = TABS.includes(search.tab as Tab) ? (search.tab as Tab) : "resumen";
  const q = useQuery(gymMetricsQuery(tenantId, month, allowed));
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);
  if (loading) return null;
  if (!allowed) return <Navigate to="/dashboard" />;

  const m = q.data ?? null;
  const set = (patch: Search) => void navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }), replace: true });
  const isCurrent = month >= monthKey(new Date());
  const exportAs = async (ext: "xlsx" | "pdf") => {
    if (!m) return;
    setBusy(ext);
    try { await deliverFile(ext === "xlsx" ? await gymMetricsXlsx(m) : await gymMetricsPdf(m, tenantName ?? "Gimnasio"), gymMetricsFileName(month, ext)); }
    catch { toast.error("No se pudo crear el archivo. Inténtalo de nuevo."); }
    finally { setBusy(null); }
  };

  return (
    <AppShell title="Métricas">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="outline" size="icon" aria-label="Mes anterior" onClick={() => set({ month: shiftMonth(month, -1) })}><ChevronLeft className="h-4 w-4" /></Button>
          <h2 className="min-w-0 truncate px-2 font-display text-lg font-semibold">{monthLabel(month)}</h2>
          <Button variant="outline" size="icon" aria-label="Mes siguiente" disabled={isCurrent} onClick={() => set({ month: shiftMonth(month, 1) })}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        <div className="flex shrink-0 gap-2">
          <Button variant="outline" size="sm" disabled={!m || busy !== null} onClick={() => void exportAs("xlsx")}><Download className="h-4 w-4" />{busy === "xlsx" ? "Creando…" : "Excel"}</Button>
          <Button variant="outline" size="sm" disabled={!m || busy !== null} onClick={() => void exportAs("pdf")}><Download className="h-4 w-4" />{busy === "pdf" ? "Creando…" : "PDF"}</Button>
        </div>
      </div>

      {q.isError && <p role="alert" className="mt-4 rounded-xl border border-destructive/40 p-4 text-sm text-destructive">No se pudieron cargar las métricas. {q.error instanceof Error ? q.error.message : ""}</p>}
      {!m && !q.isError && <p className="mt-4 text-sm text-muted-foreground">Cargando…</p>}

      {m && (
        <Tabs value={tab} onValueChange={(v) => set({ tab: v })} className="mt-4">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="resumen">Resumen</TabsTrigger>
            <TabsTrigger value="actividades">Actividades</TabsTrigger>
            <TabsTrigger value="socios">Socios</TabsTrigger>
            <TabsTrigger value="horarios">Horarios</TabsTrigger>
          </TabsList>
          <TabsContent value="resumen" className="space-y-4"><Summary m={m} onShow={(show) => set({ tab: "socios", show, act: "" })} /></TabsContent>
          <TabsContent value="actividades" className="space-y-3"><Activities m={m} onOpen={(act) => set({ tab: "socios", act, show: "" })} /></TabsContent>
          <TabsContent value="socios" className="space-y-3">
            <Members m={m} activity={search.act && m.activities.some((a) => a.id === search.act) ? search.act : null}
              filter={FILTERS.some((f) => f.key === search.show) ? (search.show as MemberFilter) : "todos"}
              onActivity={(act) => set({ act, show: "" })} onFilter={(show) => set({ show, act: "" })} />
          </TabsContent>
          <TabsContent value="horarios" className="space-y-4"><Schedule m={m} /></TabsContent>
        </Tabs>
      )}
    </AppShell>
  );
}

function Summary({ m, onShow }: { m: GymMetrics; onShow: (f: MemberFilter) => void }) {
  const t = m.totals;
  const days = m.days.map((d) => ({ ...d, label: String(Number(d.day.slice(8))) }));
  const risk = m.members.filter(atRisk).length;
  const absences = m.members.filter(repeatAbsent).length;
  const capped = m.members.filter((x) => quotaReached(x) !== null).length;
  const since = t.tracking_since ? new Date(t.tracking_since).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : null;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Activos en la app" value={n(t.app_active)} sub={since ? `de ${n(t.members)} miembros · desde el ${since}` : "Aún sin registros"} />
        <Kpi label="Han venido a clase" value={n(t.attendees)} sub={`de ${n(t.members)} miembros`} />
        <Kpi label="Altas del mes" value={n(t.new_members)} sub={t.suspended ? `${n(t.suspended)} suspendidos` : "Ningún suspendido"} />
        <Kpi label="Clases impartidas" value={n(t.classes_done)} sub={`${n(t.classes)} programadas · ${n(t.cancelled)} canceladas`} />
        <Kpi label="Ocupación media" value={pct(occupancyPct(t.spots, t.capacity))} sub={`${n(t.spots)} reservas de ${n(t.capacity)} plazas`} />
        <Kpi label="Asistencias" value={n(t.attended)} sub={`${pct(attendancePct(t.attended, t.attended + t.absent))} de las marcadas`} />
        <Kpi label="Ausencias" value={n(t.absent)} sub="Reservó y no vino" />
        <Kpi label="Sin pasar lista" value={n(t.unmarked)} sub={t.guests ? `${n(t.guests)} invitados aparte` : "Reservas sin marcar"} />
      </div>
      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h3 className="flex items-center gap-1 font-display text-base font-semibold">A revisar<InfoHelp label="A revisar">Sin venir: socios activos con cuota y ninguna asistencia este mes. Ausencias repetidas: 2 o más reservas sin venir. Tope alcanzado: han gastado las clases de su cuota de la semana o del mes.</InfoHelp></h3>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {([["riesgo", "Sin venir este mes", risk], ["ausencias", "Ausencias repetidas", absences], ["tope", "Tope de cuota alcanzado", capped]] as const).map(([key, label, count]) => (
            <Button key={key} variant="outline" className="h-auto justify-between gap-3 py-3" disabled={count === 0} onClick={() => onShow(key)}>
              <span className="min-w-0 truncate text-left">{label}</span><span className="shrink-0 font-display text-lg font-bold tabular-nums">{n(count)}</span>
            </Button>
          ))}
        </div>
      </section>
      <div className="grid gap-4 lg:grid-cols-2">
        <SeriesChart title="Clases por día" hint="Reservas, asistencias y ausencias" data={days} xKey="label"
          series={[{ key: "spots", label: "Reservas", color: C.a, kind: "line" }, { key: "attended", label: "Asistencias", color: C.b, stack: "a" }, { key: "absent", label: "Ausencias", color: C.c, stack: "a" }]}
          empty="No hay clases con reservas este mes." />
        <SeriesChart title="Activos en la app por día" hint="Personas distintas que abrieron la app" data={days} xKey="label"
          series={[{ key: "app_active", label: "Personas", color: C.a }]} empty="Sin registros de uso en este mes." />
      </div>
    </>
  );
}

function Activities({ m, onOpen }: { m: GymMetrics; onOpen: (id: string) => void }) {
  if (m.activities.length === 0) return <p className="text-sm text-muted-foreground">No hay clases este mes.</p>;
  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {m.activities.map((a) => (
        <li key={a.id} className="min-w-0 rounded-xl border border-border bg-card p-4">
          <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
            <h3 className="min-w-0 truncate font-display text-base font-semibold">{a.name}</h3>
            <span className="shrink-0 text-sm text-muted-foreground">{n(a.done)} de {n(a.classes)} clases</span>
          </div>
          <dl className="mt-3 grid grid-cols-4 gap-2 text-center">
            {([["Asistencias", n(a.attended)], ["Personas", n(a.people)], ["Ocupación", pct(occupancyPct(a.spots, a.capacity))], ["Ausencias", n(a.absent)]] as const).map(([label, value]) => (
              <div key={label} className="min-w-0"><dd className="font-display text-lg font-bold tabular-nums">{value}</dd><dt className="truncate text-xs text-muted-foreground">{label}</dt></div>
            ))}
          </dl>
          <Button variant="outline" size="sm" className="mt-3 w-full" disabled={a.people === 0} onClick={() => onOpen(a.id)}>Ver quién ha asistido</Button>
        </li>
      ))}
    </ul>
  );
}

function Flags({ x }: { x: GymMember }) {
  const cap = quotaReached(x);
  return (
    <span className="flex flex-wrap gap-1">
      {x.role !== "athlete" && <Badge variant="secondary">{roleLabel(x.role)}</Badge>}
      {x.status === "suspended" && <Badge variant="destructive">Suspendido</Badge>}
      {x.is_new && <Badge variant="secondary">Alta este mes</Badge>}
      {atRisk(x) && <Badge variant="outline">Sin venir</Badge>}
      {repeatAbsent(x) && <Badge variant="outline">Ausencias</Badge>}
      {cap && <Badge variant="outline">Tope {cap}</Badge>}
    </span>
  );
}

function Members({ m, activity, filter, onActivity, onFilter }: { m: GymMetrics; activity: string | null; filter: MemberFilter; onActivity: (id: string) => void; onFilter: (f: MemberFilter) => void }) {
  const rows = filterMembers([...m.members], filter, activity);
  const actName = activity ? m.activities.find((a) => a.id === activity)?.name : null;
  return (
    <>
      <div className="grid gap-2 sm:grid-cols-2">
        <Select value={activity ?? "all"} onValueChange={(v) => onActivity(v === "all" ? "" : v)}>
          <SelectTrigger aria-label="Actividad"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las actividades</SelectItem>
            {m.activities.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filter} onValueChange={(v) => onFilter(v as MemberFilter)}>
          <SelectTrigger aria-label="Mostrar"><SelectValue /></SelectTrigger>
          <SelectContent>{FILTERS.map((f) => <SelectItem key={f.key} value={f.key}>{f.label}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <p className="text-sm text-muted-foreground">
        {n(rows.length)} {rows.length === 1 ? "persona" : "personas"}{actName ? ` con asistencias en ${actName}` : ""}. Ordenado de más a menos asistencias.
      </p>
      {rows.length === 0 ? <p className="rounded-xl border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Nadie cumple este filtro en {monthLabel(m.totals.month.slice(0, 7)).toLowerCase()}.</p> : (
        <div className="rounded-xl border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead><TableHead>Cuota</TableHead>
                <TableHead className="text-right">{actName ? "Asist. actividad" : "Asistencias"}</TableHead>
                <TableHead className="text-right">Ausencias</TableHead><TableHead className="text-right">Reservas</TableHead>
                <TableHead>Última clase</TableHead><TableHead>En la app</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((x, i) => (
                <TableRow key={`${x.name}-${i}`}>
                  <TableCell className="min-w-40"><p className="font-medium">{x.name}</p><Flags x={x} /></TableCell>
                  <TableCell className="min-w-28 text-sm text-muted-foreground">{x.plans ?? "Sin cuota"}</TableCell>
                  <TableCell className="text-right font-medium tabular-nums">{n(attendedIn(x, activity))}{activity ? <span className="text-xs font-normal text-muted-foreground"> / {n(x.attended)}</span> : null}</TableCell>
                  <TableCell className="text-right tabular-nums">{n(x.absent)}</TableCell>
                  <TableCell className="text-right tabular-nums">{n(x.booked)}{x.monthly_limit !== null ? <span className="text-xs text-muted-foreground"> / {n(x.monthly_limit)}</span> : null}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{dayText(x.last_class)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm">{dayText(x.last_seen)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

function Schedule({ m }: { m: GymMetrics }) {
  const busy = busiestSlots(m.slots);
  const weak = weakSlots(m.slots);
  const Row = ({ label, right, sub }: { label: string; right: string; sub: string }) => (
    <li className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2 text-sm">
      <span className="min-w-0"><span className="block truncate font-medium">{label}</span><span className="block truncate text-xs text-muted-foreground">{sub}</span></span>
      <span className="shrink-0 font-display font-bold tabular-nums">{right}</span>
    </li>
  );
  return (
    <>
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h3 className="font-display text-base font-semibold">Franjas con más reservas</h3>
          {busy.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Aún no hay clases impartidas este mes.</p> : (
            <ul className="mt-1 divide-y divide-border">{busy.map((s) => <Row key={`${s.weekday}-${s.hour}`} label={slotLabel(s)} right={n(s.spots)} sub={`${n(s.classes)} clases · ${pct(occupancyPct(s.spots, s.capacity))} de ocupación`} />)}</ul>
          )}
        </section>
        <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
          <h3 className="flex items-center gap-1 font-display text-base font-semibold">Franjas con poca gente<InfoHelp label="Franjas con poca gente">Clases ya impartidas cuya ocupación media del mes queda por debajo del {WEAK_OCCUPANCY} %. Son candidatas a cambiar de hora o a unirse con otra.</InfoHelp></h3>
          {weak.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">Ninguna franja por debajo del {WEAK_OCCUPANCY} %.</p> : (
            <ul className="mt-1 divide-y divide-border">{weak.map((s) => <Row key={`${s.weekday}-${s.hour}`} label={slotLabel(s)} right={`${s.pct} %`} sub={`${n(s.classes)} clases · ${n(s.spots)} reservas de ${n(s.capacity)} plazas`} />)}</ul>
          )}
        </section>
      </div>
      <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
        <h3 className="font-display text-base font-semibold">Por profesor</h3>
        {m.coaches.length === 0 ? <p className="mt-2 text-sm text-muted-foreground">No hay clases este mes.</p> : (
          <ul className="mt-1 divide-y divide-border">{m.coaches.map((c) => <Row key={c.name} label={c.name} right={`${n(c.classes)} clases`} sub={`${n(c.attended)} asistencias · ${n(c.spots)} reservas · ${pct(occupancyPct(c.spots, c.capacity))} de ocupación`} />)}</ul>
        )}
      </section>
    </>
  );
}
