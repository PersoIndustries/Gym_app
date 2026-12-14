import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { ActivityMark } from "@/components/ActivityMark";
import { Camera, CalendarDays, ChevronRight, Megaphone } from "lucide-react";
import { calendarEventsQuery } from "@/lib/data/events";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { isMyClass, isUpcomingEnrollment, recentFinished } from "@/lib/access/class-state";
import { EMPTY_COUNTS, classesAheadQuery, classesQuery, settingsQuery } from "@/lib/data/box";
import { activitiesQuery } from "@/lib/data/gym";
import { GymNotices } from "@/components/GymNotices";
import { activityMode, classOpenLabel } from "@/lib/brand/activities";
import { atRisk, confirmed, occupied } from "@/lib/access/attendance";
import { isBoxStaff, isPlatformRole, useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/dashboard")({ head: pageHead("Inicio", "Tu resumen del box."), component: Dashboard });

function Stat({ label, value, help }: { label: string; value: string | number; help: string }) {
  return <Popover>
    <PopoverTrigger asChild>
      <button type="button" className="w-full rounded-xl border border-border bg-card p-4 text-left transition-colors hover:border-primary/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="mt-1 font-display text-2xl font-bold">{value}</p>
      </button>
    </PopoverTrigger>
    <PopoverContent className="max-w-[calc(100vw-2rem)] text-sm" side="top" align="start">
      <p className="mb-1 font-semibold">{label}</p>
      <p className="text-muted-foreground">{help}</p>
    </PopoverContent>
  </Popover>;
}

function Dashboard() {
  const { role, user, tenantId, tenantName, loading, memberships, platformRole } = useSession();
  const { data } = useQuery(classesQuery(tenantId, 0));
  const { data: ahead } = useQuery(classesAheadQuery(tenantId, 10));
  const { data: events = [] } = useQuery(calendarEventsQuery(tenantId));
  const { data: prev } = useQuery(classesQuery(tenantId, -1));
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  if (loading) return null;
  if (isPlatformRole(role)) return <Navigate to="/platform" />;
  if (!memberships.length && !platformRole) return <Navigate to="/join" />;
  const name = (user?.user_metadata?.["full_name"] as string) || user?.email?.split("@")[0] || "atleta";
  const classes = data?.classes ?? [];
  const cnt = (id: string) => ahead?.counts[id] ?? data?.counts[id] ?? EMPTY_COUNTS;
  const activityOf = (activityTypeId: string | null) => activities.find((a) => a.id === activityTypeId);
  if (isBoxStaff(role)) {
    const today = classes.filter((c) => new Date(c.starts_at).toDateString() === new Date().toDateString());
    const risky = classes.filter((c) => atRisk(c, cnt(c.id)));
    const occ = today.reduce((a, c) => a + occupied(cnt(c.id)), 0); const cap = today.reduce((a, c) => a + c.capacity, 0);
    const mineTeaching = (ahead?.classes ?? [])
      .filter((c) => c.coach_id === user?.id && c.status !== "cancelled" && new Date(c.ends_at) > new Date())
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 6);
    const mineAttending = (ahead?.classes ?? [])
      .filter((c) => c.coach_id !== user?.id && isUpcomingEnrollment(c, ahead?.mine[c.id]))
      .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
      .slice(0, 6);
    const whenStaff = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
    const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
    return (
      <AppShell title={tenantName ?? "Panel del box"}>
        <GymNotices tenantId={tenantId} />
        <section className="mt-4">
          <h2 className="mb-3 font-semibold">Clases que impartes</h2>
          {mineTeaching.length ? (
            <div className="space-y-2">{mineTeaching.map((c) => {
              const activity = activityOf(c.activity_type_id);
              return (
              <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-lg border border-border border-l-4 border-l-primary bg-card p-4 hover:border-primary">
                {isToday(c.starts_at) && <span className="absolute right-0 top-0 rounded-bl-md rounded-tr-lg bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Hoy</span>}
                <span className="flex min-w-0 items-center gap-3"><ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-10 w-10 shrink-0"/><span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span><span className="block text-sm capitalize text-muted-foreground">{whenStaff(c.starts_at)} · {confirmed(cnt(c.id))}/{c.min_attendees} mín. · {occupied(cnt(c.id))}/{c.capacity} plazas</span></span></span>
                <span className="shrink-0 text-xs font-medium text-primary">Abrir</span>
              </Link>
            );})}</div>
          ) : (
            <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No tienes clases asignadas en los próximos días.</p>
          )}
        </section>
        <section className="mt-6">
          <h2 className="mb-3 font-semibold">Clases a las que asistes</h2>
          {mineAttending.length ? (
            <div className="space-y-2">{mineAttending.map((c) => {
              const activity = activityOf(c.activity_type_id);
              const wait = ahead?.mine[c.id]?.status === "waitlist";
              return (
              <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-lg border border-border bg-card p-4 hover:border-primary">
                {isToday(c.starts_at) && <span className="absolute right-0 top-0 rounded-bl-md rounded-tr-lg bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Hoy</span>}
                <span className="flex min-w-0 items-center gap-3"><ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-10 w-10 shrink-0"/><span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span><span className="block text-sm capitalize text-muted-foreground">{whenStaff(c.starts_at)}{wait ? " · En espera" : ""}</span></span></span>
                <span className="shrink-0 text-xs font-medium text-primary">Abrir</span>
              </Link>
            );})}</div>
          ) : (
            <p className="rounded-lg border border-dashed border-border p-5 text-sm text-muted-foreground">No tienes reservas como alumno en los próximos días.</p>
          )}
        </section>
        <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat label="Clases hoy" value={today.length} help="Cuántas clases del gimnasio empiezan hoy (incluye canceladas). Es el día natural de tu zona horaria." />
          <Stat label="Clases semana" value={classes.length} help="Clases programadas en la semana en curso del calendario del box (desde el día de inicio de semana hasta el siguiente)." />
          <Stat label="En riesgo de cancelarse" value={risky.length} help="Clases de esta semana aún no empezadas, con estado programado, que no llegan al mínimo de «Asistiré» y están dentro de la ventana de cancelación automática más 12 horas de margen." />
          <Stat label="Ocupación hoy" value={`${cap ? Math.round((occ / cap) * 100) : 0}%`} help="Suma de plazas con «Asistiré» en las clases de hoy, dividida entre la suma de aforos de esas mismas clases. «Dudas» y lista de espera no cuentan como ocupadas." />
        </div>
        {risky.length > 0 && <section className="mt-6"><h2 className="mb-2 font-semibold">Clases sin mínimo</h2><div className="space-y-2">{risky.map((c) => (
          <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="flex justify-between rounded-lg border border-warning/50 bg-card px-4 py-3 text-sm"><span>{c.title} · {new Date(c.starts_at).toLocaleString("es-ES", { weekday: "short", hour: "2-digit", minute: "2-digit" })}</span><span>{confirmed(cnt(c.id))}/{c.min_attendees}</span></Link>))}</div></section>}
        <div className="mt-6 flex flex-wrap gap-2"><Button asChild><Link to="/admin/classes">Gestionar clases</Link></Button><Button asChild variant="secondary"><Link to="/admin/members">Socios</Link></Button></div>
      </AppShell>
    );
  }
  const upcoming = (ahead?.classes ?? [])
    .filter((c) => isUpcomingEnrollment(c, ahead?.mine[c.id]))
    .sort((a, b) => a.starts_at.localeCompare(b.starts_at))
    .slice(0, 3);
  const done = settings?.photo_finish_enabled === false ? undefined : recentFinished(classes, data?.mine ?? {});
  const mineAll = { ...(prev?.mine ?? {}), ...(data?.mine ?? {}) };
  const last = [...(prev?.classes ?? []), ...classes].filter(c => isMyClass(mineAll[c.id]) && new Date(c.ends_at) <= new Date()).sort((a, b) => b.starts_at.localeCompare(a.starts_at)).slice(0, 3);
  const nextEvent = events.find(e => new Date(e.ends_at) > new Date() && (e.status === "published" || e.status === "approved"));
  const when = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "long", day: "numeric", hour: "2-digit", minute: "2-digit" });
  const isToday = (iso: string) => new Date(iso).toDateString() === new Date().toDateString();
  return (
    <AppShell title={`Hola, ${name}`}>
      <GymNotices tenantId={tenantId} />
      {done && <Link to="/class/$classId" params={{ classId: done.id }} hash="foto" className="mt-4 flex items-center gap-3 rounded-xl border border-primary/60 bg-primary/10 p-4 hover:border-primary"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground"><Camera className="h-5 w-5"/></span><span className="min-w-0"><span className="block text-xs font-semibold uppercase tracking-wider text-primary">¡Entreno completado!</span><span className="block truncate font-semibold">{done.title}</span><span className="block text-sm text-muted-foreground">Haz tu foto finish y compártela</span></span></Link>}
      <h2 className="mt-6 mb-3 font-semibold">Próximas clases</h2>
      {upcoming.length ? <div className="space-y-2">{upcoming.map((c) => {
        const activity = activityOf(c.activity_type_id);
        const mode = activityMode(activity?.name ?? c.title, (activity as { mode?: string } | undefined)?.mode);
        return (
          <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="relative flex items-center justify-between gap-3 overflow-hidden rounded-lg border border-border bg-card p-4 hover:border-primary">
            {isToday(c.starts_at) && <span className="absolute right-0 top-0 rounded-bl-md rounded-tr-lg bg-primary px-2 py-0.5 text-[11px] font-medium text-primary-foreground">Hoy</span>}
            <span className="flex min-w-0 items-center gap-3">
              <ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-10 w-10 shrink-0"/>
              <span className="min-w-0">
                <span className="block truncate font-semibold">{c.title}{c.status === "cancelled" && " · Cancelada"}</span>
                <span className="block text-sm capitalize text-muted-foreground">{new Date(c.starts_at).toLocaleString("es-ES", { weekday: "long", hour: "2-digit", minute: "2-digit" })}</span>
              </span>
            </span>
            <span className="shrink-0 text-xs font-medium text-primary">{classOpenLabel(mode)}</span>
          </Link>
        );
      })}</div>
        : <div className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Aún no tienes reservas.<div className="mt-3"><Button asChild size="sm"><Link to="/calendar">Ver calendario</Link></Button></div></div>}
      <h2 className="mt-6 mb-3 font-semibold">Últimas clases realizadas</h2>
      {last.length ? <div className="space-y-2">{last.map((c) => {
        const activity = activityOf(c.activity_type_id);
        return (
          <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card p-4 hover:border-primary">
            <span className="flex min-w-0 items-center gap-3"><ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-10 w-10 shrink-0"/><span className="min-w-0"><span className="block truncate font-semibold">{c.title}</span><span className="block text-sm capitalize text-muted-foreground">{when(c.starts_at)}</span></span></span>
            <ChevronRight aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground"/>
          </Link>
        );
      })}</div>
        : <p className="text-sm text-muted-foreground">Aún no has terminado ninguna clase.</p>}
      <h2 className="mt-6 mb-3 flex items-center gap-2 font-semibold"><Megaphone className="h-4 w-4 text-primary"/>Tablón del box</h2>
      {nextEvent ? <Link to="/events/$eventId" params={{ eventId: nextEvent.id }} className="block rounded-xl border border-primary/40 bg-card p-4 hover:border-primary"><span className="text-xs font-semibold uppercase tracking-wider text-primary">Próximo evento</span><span className="mt-1 block font-display text-lg font-bold">{nextEvent.title}</span><span className="mt-1 flex items-center gap-1 text-sm capitalize text-muted-foreground"><CalendarDays className="h-4 w-4"/>{when(nextEvent.starts_at)}{nextEvent.location ? ` · ${nextEvent.location}` : ""}</span></Link>
        : <p className="text-sm text-muted-foreground">No hay eventos próximos.</p>}
      <Button asChild variant="link" className="mt-1 px-0"><Link to="/events">Ver más eventos</Link></Button>
    </AppShell>
  );
}
