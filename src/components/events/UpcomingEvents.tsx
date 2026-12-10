import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { EventCard } from "./EventCard";
import { calendarEventsQuery } from "@/lib/data/events";

/** Escaparate de la portada: los próximos eventos de la comunidad, destacados primero. */
export function UpcomingEvents() {
  const { data, isPending } = useQuery(calendarEventsQuery(null));
  const next = (data ?? []).filter(e => new Date(e.ends_at).getTime() >= Date.now()).sort((a, b) => Number(b.featured) - Number(a.featured) || a.starts_at.localeCompare(b.starts_at)).slice(0, 3);
  return <section className="mx-auto max-w-6xl px-5 pb-20">
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0"><h2 className="text-3xl font-bold">Próximos eventos</h2><p className="mt-1 text-muted-foreground">Competiciones, carreras y quedadas abiertas a toda la comunidad.</p></div>
      <div className="flex flex-col gap-2 sm:flex-row"><Button asChild><Link to="/eventos">Ver calendario</Link></Button><Button asChild variant="secondary"><Link to="/eventos/proponer">Proponer un evento</Link></Button></div>
    </div>
    {isPending ? <p className="text-sm text-muted-foreground">Cargando eventos…</p> : next.length ? <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{next.map(e => <EventCard key={e.id} e={e} to="public" />)}</div> : <p className="text-sm text-muted-foreground">Todavía no hay eventos publicados. Si organizas uno, propónlo y lo añadimos al calendario.</p>}
  </section>;
}
