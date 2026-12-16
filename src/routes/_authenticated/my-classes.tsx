import { createFileRoute, Link } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { clearParticipation, myEventsQuery, setParticipation } from "@/lib/data/events";
import { isMyClass, isUpcomingEnrollment } from "@/lib/access/class-state";
import { EVENT_INTENT_LABEL, type EventIntent } from "@/lib/access/events";
import { cn } from "@/lib/utils";
import { AppShell } from "@/components/layout/AppShell";
import { ActivityMark } from "@/components/ActivityMark";
import { AthleteLevelPanel } from "@/components/AthleteLevelPanel";
import { ClassCard } from "@/components/ClassCard";
import { Button } from "@/components/ui/button";
import { EMPTY_COUNTS, classesAheadQuery, classesQuery } from "@/lib/data/box";
import { useClassActions } from "@/lib/data/use-class-actions";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";
import { activitiesQuery, coachesQuery, myPlanQuery } from "@/lib/data/gym";
import { canAccessClass } from "@/lib/access/membership";
import { useMonthUsage } from "@/lib/data/use-month-usage";

const EVENT_STYLE: Record<EventIntent, string> = {
  going: "border-success/40 bg-success/15 text-success ring-1 ring-current",
  interested: "border-warning/40 bg-warning/15 text-warning ring-1 ring-current",
  not_going: "border-destructive/25 bg-destructive/10 text-destructive ring-1 ring-current",
};

export const Route = createFileRoute("/_authenticated/my-classes")({ head: pageHead("Mi actividad", "Tus clases, eventos e historial de entrenos."), component: MyClasses });
function MyClasses() {
  const { tenantId, user } = useSession();
  const qc = useQueryClient();
  const { data: plan } = useQuery(myPlanQuery(tenantId, user?.id));
  const week = useQuery(classesQuery(tenantId, 0));
  const ahead = useQuery(classesAheadQuery(tenantId, 10));
  const { data: coaches = [] } = useQuery(coachesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { book, leave, busy } = useClassActions();
  const monthUsage = useMonthUsage(new Date(), new Date(Date.now() + 10 * 86400000));
  const p = useQuery(classesQuery(tenantId, -1));
  const { data: myEvents = [] } = useQuery(myEventsQuery(user?.id, tenantId));
  const [tab, setTab] = useState<"next" | "history" | "level">("next");
  const eventIntent = useMutation({
    mutationFn: async (v: { id: string; intent: EventIntent; looking_for_partner: boolean; category: string | null; note: string | null }) => {
      if (!tenantId || !user) throw new Error("Inicia sesión");
      if (v.intent === "not_going") return clearParticipation(v.id, tenantId, user.id);
      return setParticipation(v.id, tenantId, user.id, {
        intent: v.intent,
        looking_for_partner: v.looking_for_partner,
        category: v.category,
        note: v.looking_for_partner ? v.note : null,
      });
    },
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ["my-events"] }); void qc.invalidateQueries({ queryKey: ["event-me"] }); void qc.invalidateQueries({ queryKey: ["event-attendees"] }); void qc.invalidateQueries({ queryKey: ["event-going"] }); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const history = [p.data, week.data].flatMap(d => d ? d.classes.filter(c => isMyClass(d.mine[c.id]) && new Date(c.ends_at) <= new Date()) : []).sort((x, y) => y.starts_at.localeCompare(x.starts_at));
  const events = myEvents.flatMap(r => r.community_events && new Date(r.community_events.ends_at) > new Date() ? [{ ...r.community_events, intent: r.intent as EventIntent, looking_for_partner: r.looking_for_partner, category: r.category, note: r.note }] : []).sort((x, y) => x.starts_at.localeCompare(y.starts_at));
  const dateFmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const all = (ahead.data?.classes ?? [])
    .filter((c) => isUpcomingEnrollment(c, ahead.data?.mine[c.id]))
    .map((c) => ({ c, d: ahead.data! }));
  const myActivityIds = useMemo(() => {
    const ids = new Set<string>();
    for (const d of [ahead.data, week.data, p.data]) {
      if (!d) continue;
      for (const c of d.classes) {
        if (c.activity_type_id && isMyClass(d.mine[c.id])) ids.add(c.activity_type_id);
      }
    }
    for (const id of plan?.allowed_activity_type_ids ?? []) ids.add(id);
    return [...ids];
  }, [ahead.data, week.data, p.data, plan?.allowed_activity_type_ids]);
  return (
    <AppShell title="Mi actividad">
      <div className="mb-4 grid grid-cols-3 gap-1 rounded-lg bg-muted p-1">{([["next","Próximas"],["history","Historial"],["level","Mi nivel"]] as const).map(([k,l]) => <button key={k} onClick={() => setTab(k)} className={cn("rounded-md py-2 text-sm font-medium", tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground")}>{l}</button>)}</div>
      {tab === "level" ? <AthleteLevelPanel myActivityIds={myActivityIds} /> : tab === "history" ? (history.length ? <div className="space-y-2">{history.map(c => {
        const activity = activities.find((a) => a.id === c.activity_type_id);
        return (
          <Link key={c.id} to="/class/$classId" params={{ classId: c.id }} className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 hover:border-primary">
            <ActivityMark url={activity?.logo_url} name={activity?.name ?? c.title} className="h-10 w-10 shrink-0" />
            <span className="min-w-0"><p className="font-semibold">{c.title}{c.status === "cancelled" && " · Cancelada"}</p><p className="text-sm capitalize text-muted-foreground">{dateFmt(c.starts_at)} · resultados y foto</p></span>
          </Link>
        );
      })}</div> : <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">Aún no hay entrenos en tu historial.</p>) : <>
      {events.length > 0 && <section className="mb-5"><h2 className="mb-2 text-sm font-semibold">Eventos</h2><div className="space-y-2">{events.map(e => (
        <div key={e.id} className="rounded-lg border border-primary/40 bg-card p-3">
          <Link to="/events/$eventId" params={{ eventId: e.id }} className="block hover:text-primary">
            <p className="font-semibold">{e.title}</p>
            <p className="mt-0.5 text-sm capitalize text-muted-foreground">{dateFmt(e.starts_at)}</p>
          </Link>
          <div className="mt-2 flex flex-wrap gap-1">
            {(Object.keys(EVENT_INTENT_LABEL) as EventIntent[]).map((i) => {
              const selected = e.intent === i;
              return (
                <Button key={i} size="sm" variant="outline" aria-pressed={selected} disabled={eventIntent.isPending}
                  className={cn("h-7 px-2 text-xs font-medium", selected ? EVENT_STYLE[i] : "border-border bg-transparent text-muted-foreground")}
                  onClick={() => {
                    if (selected) {
                      if (!tenantId || !user) return;
                      eventIntent.mutate({ id: e.id, intent: "not_going", looking_for_partner: false, category: null, note: null });
                      return;
                    }
                    eventIntent.mutate({ id: e.id, intent: i, looking_for_partner: i === "not_going" ? false : e.looking_for_partner, category: i === "not_going" ? null : e.category, note: e.note });
                  }}>
                  {EVENT_INTENT_LABEL[i]}
                </Button>
              );
            })}
          </div>
        </div>
      ))}</div></section>}
      <h2 className="mb-2 text-sm font-semibold">Clases</h2>
      {all.length === 0 ? <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">No tienes clases próximas.</p> :
        <div className="space-y-2">{all.map(({ c, d }) => <div key={c.id}><p className="mb-1 text-xs capitalize text-muted-foreground">{new Date(c.starts_at).toLocaleDateString("es-ES", { weekday: "long", day: "numeric" })}</p>
          <ClassCard c={c} blockedReason={(() => { const access = canAccessClass(plan ?? null, { ...c, coach: c.coach_name ?? "", booked: 0, activity_type_id: c.activity_type_id ?? "" }, 0, undefined, monthUsage(c)); return access.allowed ? undefined : access.reason; })()} coachAvatar={coaches.find(x => x.user_id === c.coach_id)?.avatar_url} counts={d.counts[c.id] ?? EMPTY_COUNTS} mine={d.mine[c.id]} busy={busy} onIntent={(intent) => book.mutate({ id: c.id, intent })} onLeave={() => leave.mutate(c.id)} /></div>)}</div>}
      </>}
    </AppShell>
  );
}
