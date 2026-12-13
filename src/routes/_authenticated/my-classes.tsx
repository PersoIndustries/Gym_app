import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { myEventsQuery } from "@/lib/data/events";
import { isMyClass } from "@/lib/access/class-state";
import { cn } from "@/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { AppShell } from "@/components/layout/AppShell";
import { ClassCard } from "@/components/ClassCard";
import { EMPTY_COUNTS, classesAheadQuery, classesQuery } from "@/lib/data/box";
import { useClassActions } from "@/lib/data/use-class-actions";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";
import { isUpcomingEnrollment } from "@/lib/access/class-state";
import { coachesQuery, myPlanQuery } from "@/lib/data/gym";
import { canAccessClass } from "@/lib/access/membership";
import { useMonthUsage } from "@/lib/data/use-month-usage";

export const Route = createFileRoute("/_authenticated/my-classes")({ head: pageHead("Mi actividad", "Tus clases, eventos e historial de entrenos."), component: MyClasses });
function MyClasses() {
  const { tenantId, user } = useSession();
  const { data: plan } = useQuery(myPlanQuery(tenantId, user?.id));
  const week = useQuery(classesQuery(tenantId, 0));
  const ahead = useQuery(classesAheadQuery(tenantId, 10));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { book, leave, busy } = useClassActions();
  const monthUsage = useMonthUsage(new Date(), new Date(Date.now() + 10 * 86400000));
  const p = useQuery(classesQuery(tenantId, -1));
  const { data: myEvents = [] } = useQuery(myEventsQuery(user?.id, tenantId));
  const [tab, setTab] = useState<"next" | "history">("next");
  const history = [p.data, week.data].flatMap(d => d ? d.classes.filter(c => isMyClass(d.mine[c.id]) && new Date(c.ends_at) <= new Date()) : []).sort((x, y) => y.starts_at.localeCompare(x.starts_at));
  const events = myEvents.flatMap(r => r.community_events && new Date(r.community_events.ends_at) > new Date() ? [{ ...r.community_events, intent: r.intent }] : []).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  const dateFmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const all = (ahead.data?.classes ?? [])
    .filter((c) => isUpcomingEnrollment(c, ahead.data?.mine[c.id]))
    .map((c) => ({ c, d: ahead.data! }));
  return (
    <AppShell title="Mi actividad">
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">{([["next","Próximas"],["history","Historial"]] as const).map(([k,l]) => <button key={k} onClick={() => setTab(k)} className={cn("rounded-md py-2 text-sm font-medium", tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>{l}</button>)}</div>
      {tab === "history" ? (history.length ? <div className="space-y-2">{history.map(c => <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="block rounded-lg border border-border bg-card p-4 hover:border-primary"><p className="font-semibold">{c.title}{c.status === "cancelled" && " · Cancelada"}</p><p className="text-sm capitalize text-muted-foreground">{dateFmt(c.starts_at)} · resultados y foto</p></Link>)}</div> : <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Aún no hay entrenos en tu historial.</p>) : <>
      {events.length > 0 && <section className="mb-5"><h2 className="mb-2 text-sm font-semibold">Eventos</h2><div className="space-y-2">{events.map(e => <Link key={e.id} to="/events/$eventId" params={{ eventId: e.id }} className="block rounded-lg border border-primary/40 bg-card p-4 hover:border-primary"><p className="font-semibold">{e.title}</p><p className="text-sm capitalize text-muted-foreground">{dateFmt(e.starts_at)} · {e.intent === "going" ? "Voy" : "Me interesa"}</p></Link>)}</div></section>}
      <h2 className="mb-2 text-sm font-semibold">Clases</h2>
      {all.length === 0 ? <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No tienes clases próximas.</p> :
        <div className="space-y-2">{all.map(({ c, d }) => <div key={c.id}><p className="mb-1 text-xs capitalize text-muted-foreground">{new Date(c.starts_at).toLocaleDateString("es-ES", { weekday: "long", day: "numeric" })}</p>
          <ClassCard c={c} blockedReason={(() => { const access = canAccessClass(plan ?? null, { ...c, coach: c.coach_name ?? "", booked: 0, activity_type_id: c.activity_type_id ?? "" }, 0, undefined, monthUsage(c)); return access.allowed ? undefined : access.reason; })()} coachAvatar={coaches.find(x => x.user_id === c.coach_id)?.avatar_url} counts={d.counts[c.id] ?? EMPTY_COUNTS} mine={d.mine[c.id]} busy={busy} onIntent={(intent) => book.mutate({ id: c.id, intent })} onLeave={() => leave.mutate(c.id)} /></div>)}</div>}
      </>}
    </AppShell>
  );
}
