import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Kpi, SeriesChart, UsageBar } from "@/components/platform/MetricCharts";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { attendancePct, fmtBytes, occupancyPct, REFERENCE_LIMITS, usageLevel } from "@/lib/access/usage-metrics";
import { asPeriod, METRIC_PERIODS, platformMetricsQuery, type MetricTenant } from "@/lib/data/metrics";
import { computeMrr, fmtEUR, platformTenantsQuery } from "@/lib/data/platform";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";

const TABS = ["actividad", "uso", "negocio"] as const;
type Tab = (typeof TABS)[number];
type Search = { tab?: string; days?: number; gym?: string };

export const Route = createFileRoute("/_authenticated/metrics")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    if (typeof s["tab"] === "string") out.tab = s["tab"];
    const days = Number(s["days"]);
    if (Number.isFinite(days) && days > 0) out.days = days;
    if (typeof s["gym"] === "string" && s["gym"]) out.gym = s["gym"];
    return out;
  },
  head: pageHead("Métricas", "Actividad, uso y negocio de la plataforma."),
  component: Metrics,
});

const n = (v: number) => v.toLocaleString("es-ES");
const pctText = (v: number | null) => (v === null ? "—" : `${v} %`);
const dayLabel = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString("es-ES", { day: "numeric", month: "short" });
const C = { a: "var(--chart-1)", b: "var(--chart-2)", c: "var(--chart-3)", d: "var(--chart-4)", e: "var(--chart-5)" };
const PROVIDER: Record<string, string> = { google: "Google", email: "Correo y contraseña" };

function Metrics() {
  const { platformRole, loading } = useSession();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const tab: Tab = TABS.includes(search.tab as Tab) ? (search.tab as Tab) : "actividad";
  const days = asPeriod(search.days);
  const tenantsQ = useQuery(platformTenantsQuery());
  const tenants = tenantsQ.data ?? [];
  const gym = search.gym && tenants.some((t) => t.id === search.gym) ? search.gym : null;
  const metricsQ = useQuery(platformMetricsQuery(days, gym, !!platformRole));
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;

  const m = metricsQ.data;
  const t = m?.totals;
  const series = (m?.days ?? []).map((d) => ({ ...d, label: dayLabel(d.day) }));
  const hours = (m?.hours ?? []).map((h) => ({ ...h, label: `${String(h.hour).padStart(2, "0")}h` }));
  const sum = (k: "logins" | "signups" | "joins" | "bookings" | "classes" | "capacity" | "spots" | "attended" | "absent" | "notices" | "opens") => series.reduce((a, d) => a + d[k], 0);
  const peakDay = series.reduce((a, d) => Math.max(a, d.peak), 0);
  const since = t?.tracking_since ? new Date(t.tracking_since).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" }) : null;
  const scope = gym ? (tenants.find((x) => x.id === gym)?.name ?? "Gimnasio") : "Todos los gimnasios";
  const noTracking = "Aún no hay registros: la app empieza a contar el uso desde ahora.";

  const mrr = computeMrr(tenants);
  const activeBoxes = tenants.filter((x) => x.status === "active");
  const trial = tenants.filter((x) => x.status === "trial");
  const members = tenants.reduce((a, x) => a + x.members, 0);
  const err = metricsQ.error ?? tenantsQ.error;

  const filters = (
    <>
      <Select value={gym ?? "all"} onValueChange={(v) => navigate({ to: ".", search: (prev) => { const { gym: _g, ...rest } = prev; return v === "all" ? rest : { ...rest, gym: v }; } })}>
        <SelectTrigger className="w-full sm:w-56" aria-label="Gimnasio"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todos los gimnasios</SelectItem>
          {tenants.map((x) => <SelectItem key={x.id} value={x.id}>{x.name}</SelectItem>)}
        </SelectContent>
      </Select>
      <Select value={String(days)} onValueChange={(v) => navigate({ to: ".", search: (prev) => ({ ...prev, days: Number(v) }) })}>
        <SelectTrigger className="w-full sm:w-40" aria-label="Periodo"><SelectValue /></SelectTrigger>
        <SelectContent>
          {METRIC_PERIODS.map((p) => <SelectItem key={p} value={String(p)}>Últimos {p} días</SelectItem>)}
        </SelectContent>
      </Select>
    </>
  );

  return (
    <ConsoleShell title="Métricas" subtitle="Actividad, uso frente a límites y negocio" action={filters}>
      {err && <p className="mb-4 text-sm text-destructive">{err instanceof Error ? err.message : "Error al cargar"}</p>}
      <Tabs value={tab} onValueChange={(v) => navigate({ to: ".", search: (prev) => ({ ...prev, tab: v }) })}>
        <TabsList className="mb-4 grid w-full grid-cols-3 sm:inline-flex sm:w-auto">
          <TabsTrigger value="actividad">Actividad</TabsTrigger>
          <TabsTrigger value="uso">Uso y límites</TabsTrigger>
          <TabsTrigger value="negocio">Negocio</TabsTrigger>
        </TabsList>

        <TabsContent value="actividad" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            {scope} · últimos {days} días. {since ? `El uso de la app se registra desde el ${since}.` : "El uso de la app empieza a registrarse ahora; los días anteriores salen a cero."}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6">
            <Kpi label="En línea ahora" value={t ? n(t.online_now) : "…"} sub="Últimos 5 minutos" />
            <Kpi label="Activos hoy" value={t ? n(t.active_today) : "…"} />
            <Kpi label="Activos 7 días" value={t ? n(t.active_7d) : "…"} />
            <Kpi label="Activos 30 días" value={t ? n(t.active_30d) : "…"} />
            <Kpi label="Logins hoy" value={t ? n(t.logins_today) : "…"} sub="Toda la plataforma" />
            <Kpi label="Logins este mes" value={t ? n(t.logins_month) : "…"} {...(t ? { sub: `${n(t.logins_30d)} en 30 días` } : {})} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <SeriesChart title="Usuarios activos por día" hint={`Personas distintas que abrieron la app. Pico: ${n(peakDay)} en una misma hora.`} data={series} xKey="label" empty={noTracking}
              series={[{ key: "active", label: "Activos", color: C.a }, { key: "peak", label: "Pico en una hora", color: C.b, kind: "line" }]} />
            <SeriesChart title="Inicios de sesión y aperturas" hint={`${n(sum("logins"))} logins y ${n(sum("opens"))} aperturas de la app en el periodo.`} data={series} xKey="label"
              series={[{ key: "logins", label: "Logins", color: C.b }, { key: "opens", label: "Aperturas", color: C.e, kind: "line" }]} />
            <SeriesChart title="Nuevos usuarios" hint={`${n(sum("signups"))} cuentas nuevas y ${n(sum("joins"))} altas en gimnasios.`} data={series} xKey="label"
              series={[{ key: "signups", label: "Cuentas nuevas", color: C.a }, { key: "joins", label: "Altas en gimnasios", color: C.c }]} />
            <SeriesChart title="Asistencia a clases por día" hint={`${n(sum("classes"))} clases · ${n(sum("spots"))} plazas reservadas · ${n(sum("attended"))} asistencias · ocupación ${pctText(occupancyPct(sum("spots"), sum("capacity")))}.`} data={series} xKey="label"
              series={[{ key: "spots", label: "Plazas reservadas", color: C.b }, { key: "attended", label: "Asistieron", color: C.a }, { key: "absent", label: "No vinieron", color: C.d }]} />
            <SeriesChart title="Reservas hechas por día" hint="Cuándo se apuntan a clase: marca los días de más carga." data={series} xKey="label"
              series={[{ key: "bookings", label: "Reservas", color: C.a }, { key: "notices", label: "Avisos generados", color: C.c, kind: "line" }]} />
            <SeriesChart title="Horas punta" hint="Suma del periodo por hora del día (hora de Madrid)." data={hours} xKey="label"
              series={[{ key: "bookings", label: "Reservas", color: C.a }, { key: "users", label: "Usuarios activos", color: C.b, kind: "line" }]} />
          </div>
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold">Por gimnasio</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(m?.tenants ?? []).map((g) => <GymCard key={g.id} g={g} days={days} />)}
              {m && m.tenants.length === 0 && <li className="text-sm text-muted-foreground">No hay gimnasios.</li>}
              {!m && !err && <li className="text-sm text-muted-foreground">Cargando…</li>}
            </ul>
          </section>
        </TabsContent>

        <TabsContent value="uso" className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Consumo real de la plataforma. Los topes de base de datos, archivos y usuarios mensuales son los del plan gratuito de Supabase, como referencia: revisa el plan contratado.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            <section className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-5">
              <h2 className="font-display text-base font-semibold">Servicios externos</h2>
              {t ? (
                <>
                  <UsageBar label="Usuarios con sesión en 30 días" used={t.users_signed_30d} max={REFERENCE_LIMITS.monthlyUsers} note={`${n(t.users_signed_month)} este mes · ${n(t.users_total)} cuentas en total`} />
                  <UsageBar label="Base de datos" used={t.db_bytes} max={REFERENCE_LIMITS.dbBytes} format={fmtBytes} />
                  <UsageBar label="Archivos (logos)" used={t.storage_bytes} max={REFERENCE_LIMITS.storageBytes} format={fmtBytes} note={`${n(t.storage_objects)} archivos`} />
                  {usageLevel(t.connections, t.max_connections) === "ok" ? (
                    <div className="min-w-0">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 text-sm">
                        <span className="min-w-0 truncate">Conexiones trabajando ahora</span>
                        <span className="shrink-0 font-medium tabular-nums">{n(t.connections_active)}</span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">En reposo: {n(Math.max(t.connections - t.connections_active, 0))} de {n(t.max_connections)}. Las mantiene abiertas el propio servicio; no son personas conectadas.</p>
                    </div>
                  ) : (
                    <UsageBar label="Conexiones a la base de datos" used={t.connections} max={t.max_connections} note={`${n(t.connections_active)} trabajando ahora`} />
                  )}
                </>
              ) : <p className="text-sm text-muted-foreground">Cargando…</p>}
            </section>
            <section className="rounded-xl border border-border bg-card p-4 sm:p-5">
              <h2 className="font-display text-base font-semibold">Avisos y acceso</h2>
              {t ? (
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <Fact label="Móviles con avisos" value={n(t.push_devices)} sub={`${n(t.push_users)} personas`} />
                  <Fact label="Avisos en cola" value={n(t.notices_queued)} sub="Aún pueden salir al móvil" />
                  <Fact label="Caducados sin enviar" value={n(t.notices_expired_7d)} sub="En 7 días · siguen en la campanita" />
                  <Fact label="Avisos en 24 h" value={n(t.notices_24h)} />
                  <Fact label="Avisos en 7 días" value={n(t.notices_7d)} />
                  {Object.entries(t.providers).map(([k, v]) => <Fact key={k} label={`Cuentas con ${PROVIDER[k] ?? k}`} value={n(v)} />)}
                </dl>
              ) : <p className="mt-3 text-sm text-muted-foreground">Cargando…</p>}
            </section>
          </div>
          <section>
            <h2 className="mb-2 font-display text-lg font-semibold">Límites del plan por gimnasio</h2>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {(m?.tenants ?? []).map((g) => {
                const near = [usageLevel(g.members, g.max_members), usageLevel(g.staff, g.max_staff), usageLevel(g.activity_types, g.max_activity_types), usageLevel(g.member_plans, g.max_member_plans)];
                const alert = near.includes("full") ? "En el tope" : near.includes("warn") ? "Cerca del tope" : null;
                return (
                  <li key={g.id} className="space-y-3 rounded-xl border border-border bg-card p-4">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
                      <span className="min-w-0"><span className="block truncate font-medium">{g.name}</span><span className="block text-xs text-muted-foreground">Plan {g.plan_id ?? "sin asignar"}</span></span>
                      {alert && <Badge variant={alert === "En el tope" ? "destructive" : "secondary"}>{alert}</Badge>}
                    </div>
                    <UsageBar label="Socios y equipo" used={g.members} max={g.max_members} />
                    <UsageBar label="Profesores y administradores" used={g.staff} max={g.max_staff} />
                    <UsageBar label="Tipos de clase" used={g.activity_types} max={g.max_activity_types} />
                    <UsageBar label="Cuotas" used={g.member_plans} max={g.max_member_plans} />
                  </li>
                );
              })}
            </ul>
          </section>
        </TabsContent>

        <TabsContent value="negocio">
          <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-5">
            <Kpi label="MRR" value={tenantsQ.isLoading ? "…" : fmtEUR(mrr)} />
            <Kpi label="ARR estimado" value={tenantsQ.isLoading ? "…" : fmtEUR(mrr * 12)} />
            <Kpi label="Ingreso medio por box activo" value={tenantsQ.isLoading ? "…" : fmtEUR(activeBoxes.length ? Math.round(mrr / activeBoxes.length) : 0)} />
            <Kpi label="Gimnasios" value={tenantsQ.isLoading ? "…" : String(tenants.length)} sub={`${activeBoxes.length} activos · ${trial.length} en prueba`} />
            <Kpi label="Socios en la red" value={tenantsQ.isLoading ? "…" : n(members)} />
          </div>
          <p className="mb-4 text-sm text-muted-foreground">Cifras calculadas con el precio de cada plan; todavía no hay cobros reales registrados.</p>
          <section className="overflow-x-auto rounded-xl border border-border bg-card">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Box</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Plan</TableHead>
                  <TableHead className="text-right">Socios</TableHead>
                  <TableHead className="text-right">Cuota/mes</TableHead>
                  <TableHead className="text-right">€ por socio</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {tenants.map((x) => (
                  <TableRow key={x.id}>
                    <TableCell className="font-medium">{x.name}</TableCell>
                    <TableCell><Badge variant={x.status === "active" ? "default" : x.status === "trial" ? "secondary" : "outline"}>{x.status}</Badge></TableCell>
                    <TableCell>{x.plan_label}{x.billing === "year" ? " · anual" : ""}</TableCell>
                    <TableCell className="text-right">{x.members}</TableCell>
                    <TableCell className="text-right">{fmtEUR(x.monthly_cents)}</TableCell>
                    <TableCell className="text-right">{fmtEUR(Math.round(x.monthly_cents / Math.max(1, x.members)))}</TableCell>
                  </TableRow>
                ))}
                {!tenantsQ.isLoading && tenants.length === 0 && (
                  <TableRow><TableCell colSpan={6} className="text-center text-sm text-muted-foreground">No hay gimnasios.</TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </section>
        </TabsContent>
      </Tabs>
    </ConsoleShell>
  );
}

function Fact({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-display text-lg font-bold tabular-nums">{value}</dd>
      {sub && <dd className="text-xs text-muted-foreground">{sub}</dd>}
    </div>
  );
}

function GymCard({ g, days }: { g: MetricTenant; days: number }) {
  return (
    <li className="rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
        <span className="min-w-0 truncate font-medium">{g.name}</span>
        {g.pending_requests > 0 && <Badge variant="secondary">{g.pending_requests} por aceptar</Badge>}
      </div>
      <dl className="mt-3 grid grid-cols-3 gap-x-3 gap-y-3 text-sm">
        <Fact label="Activos hoy" value={n(g.active_today)} />
        <Fact label="7 días" value={n(g.active_7d)} />
        <Fact label="30 días" value={n(g.active_30d)} sub={`de ${n(g.members)}`} />
        <Fact label="Clases" value={n(g.classes)} sub={`${days} días`} />
        <Fact label="Asistencias" value={n(g.attended)} sub={`${n(g.spots)} plazas`} />
        <Fact label="Ocupación" value={pctText(occupancyPct(g.spots, g.capacity))} sub={`Asisten ${pctText(attendancePct(g.attended, g.spots))}`} />
      </dl>
      <p className="mt-3 text-xs text-muted-foreground">{n(g.new_members)} altas nuevas en {days} días</p>
    </li>
  );
}
