import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, CalendarDays, ChevronRight } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/layout/Logo";
import { EventActivities } from "@/components/events/EventActivities";
import { EventEditor } from "@/components/events/EventEditor";
import { OwnedEventEditor } from "@/components/events/EventOwnership";
import { eventQuery } from "@/lib/data/events";
import { organizerEventsQuery, ownershipClaimsQuery } from "@/lib/data/organizer";
import { EVENT_STATUS_LABEL, eventLevelLabel } from "@/lib/access/events";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/organizer")({
  head: pageHead("Mis eventos · Organizador", "Gestiona tus eventos y actividades delegadas, con autoría verificada por Meowscle."),
  validateSearch: (s: Record<string, unknown>) => { const event = z.string().uuid().safeParse(s["event"]); return event.success ? { event: event.data } : {}; },
  loader: ({ context }) => Promise.all([context.queryClient.ensureQueryData(organizerEventsQuery()), context.queryClient.ensureQueryData(ownershipClaimsQuery())]),
  component: OrganizerPage,
});

function OrganizerPage() {
  const { data: events } = useSuspenseQuery(organizerEventsQuery());
  const { data: claims } = useSuspenseQuery(ownershipClaimsQuery());
  const { event: selectedId } = Route.useSearch();
  const { user } = useSession();
  const selected = events.find(e => e.id === selectedId);
  return <div className="min-h-screen bg-background">
    <header className="border-b border-border"><div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-4"><Logo /><Button asChild variant="ghost" size="sm"><Link to="/events"><ArrowLeft className="mr-1 h-4 w-4" />Eventos</Link></Button></div></header>
    <main className="mx-auto max-w-5xl px-4 py-6">
      <h1 className="mb-6 text-2xl font-bold">Mis eventos · Organizador</h1>
      <div className="grid gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
        <nav aria-label="Mis eventos" className="min-w-0">
          {!events.length && <p className="text-sm text-muted-foreground">Todavía no tienes eventos ni actividades a tu cargo.</p>}
          <ul className="divide-y divide-border">{events.map(e => <li key={e.id}><Link to="/organizer" search={{ event: e.id }} aria-current={selected?.id === e.id ? "page" : undefined} className="flex items-start gap-2 py-3 text-sm aria-[current=page]:text-primary"><CalendarDays className="mt-0.5 h-4 w-4 shrink-0" /><span className="min-w-0 flex-1"><span className="block break-words font-medium">{e.title}</span><span className="block text-xs text-muted-foreground">{e.can_manage ? "Organizador" : "Actividad delegada"} · {EVENT_STATUS_LABEL[e.status] ?? e.status}</span></span><ChevronRight className="h-4 w-4 shrink-0" /></Link></li>)}</ul>
          {events.length === 200 && <p className="mt-3 text-xs text-muted-foreground">Se muestran los 200 eventos más recientes.</p>}
          {claims.length > 0 && <section className="mt-6 border-t border-border pt-4"><h2 className="mb-2 text-sm font-semibold">Mis solicitudes de autoría</h2><ul className="space-y-3">{claims.map(c => <li key={c.id} className="text-sm"><p className="break-words">{c.community_events?.title ?? "Evento"}</p><p className="text-xs text-muted-foreground">{c.status === "approved" ? "Aprobada" : c.status === "rejected" ? "Rechazada" : "En revisión"}{c.review_note ? ` · ${c.review_note}` : ""}</p></li>)}</ul></section>}
        </nav>
        <section className="min-w-0">
          {selected ? <OrganizerEvent key={selected.id} id={selected.id} canManage={selected.can_manage} userId={user?.id} /> : <p className="text-sm text-muted-foreground">{selectedId ? "No tienes permiso para gestionar este evento." : "Selecciona un evento."}</p>}
        </section>
      </div>
    </main>
  </div>;
}

function OrganizerEvent({ id, canManage, userId }: { id: string; canManage: boolean; userId: string | undefined }) {
  const { data: e, isError, isLoading } = useQuery(eventQuery(id));
  if (isLoading) return <p className="text-sm text-muted-foreground">Cargando evento…</p>;
  if (isError) return <p role="alert" className="text-sm text-destructive">No se pudo cargar el evento.</p>;
  if (!e) return <p className="text-sm text-muted-foreground">Este evento ya no está disponible.</p>;
  return <>
    <p className="text-xs text-muted-foreground">{eventLevelLabel(e, e.tenants?.name)}</p>
    <h2 className="mt-1 break-words text-xl font-semibold">{e.title}</h2>
    <p className="mt-1 text-sm text-muted-foreground">{new Date(e.starts_at).toLocaleString("es-ES")}{e.location ? ` · ${e.location}` : ""}</p>
    <div className="mt-3 flex flex-wrap gap-2"><Button asChild size="sm" variant="secondary"><Link to="/events/$eventId" params={{ eventId: e.id }}>Ver evento</Link></Button>
      {canManage && (e.origin === "external" && e.status === "published" ? <OwnedEventEditor event={e} /> : e.origin === "gym" ? <EventEditor tenant={e.tenant_id} event={e} /> : e.origin === "official" ? <EventEditor tenant={null} event={e} /> : null)}
    </div>
    <EventActivities eventId={e.id} eventStart={e.starts_at} tenantId={null} userId={userId} myIntent={null} managementOnly />
  </>;
}