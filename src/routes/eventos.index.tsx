import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, ChevronLeft, ChevronRight, List, Megaphone } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { EventCard } from "@/components/events/EventCard";
import { calendarEventsQuery } from "@/lib/data/events";
import { EVENT_FORMAT_LABEL, EVENT_KIND_LABEL, dayKey, eventsOnDay, filterEvents, monthCells, safeMonth, shiftMonth } from "@/lib/access/events";
import { cn } from "@/lib/utils";
import { pageHead } from "@/lib/seo";

type Search = { vista?: string; mes?: string; dia?: string; tipo?: string; formato?: string; q?: string };
type Key = keyof Search;
const KEYS: Key[] = ["vista", "mes", "dia", "tipo", "formato", "q"];

export const Route = createFileRoute("/eventos/")({
  head: pageHead("Calendario de eventos", "Competiciones, carreras y quedadas abiertas a toda la comunidad de Meowscle. Consulta fechas y lugares, o propón tu evento."),
  validateSearch: (s: Record<string, unknown>): Search => {
    const o: Search = {};
    for (const k of KEYS) { const v = s[k]; if (typeof v === "string" && v) o[k] = v.slice(0, 80); }
    return o;
  },
  component: PublicEvents,
});

const monthTitle = (ym: string) => { const [y = 0, m = 1] = ym.split("-").map(Number); return new Date(y, m - 1, 1).toLocaleDateString("es-ES", { month: "long", year: "numeric" }); };

function PublicEvents() {
  const s = Route.useSearch();
  const navigate = Route.useNavigate();
  const [now] = useState(() => new Date());
  const { data: events = [], isPending, isError } = useQuery(calendarEventsQuery(null));
  const set = (patch: Partial<Record<Key, string>>) => void navigate({ to: ".", replace: true, resetScroll: false, search: prev => { const next = { ...prev }; for (const k of KEYS) { const v = patch[k]; if (v === undefined) continue; if (v) next[k] = v; else delete next[k]; } return next; } });
  const upcoming = filterEvents(events.filter(e => new Date(e.ends_at) >= now), { q: s.q, kind: s.tipo, format: s.formato });
  const month = s.vista === "mes";
  const ym = safeMonth(s.mes, now);
  const cells = monthCells(ym);
  const day = s.dia && s.dia.startsWith(ym) ? s.dia : null;
  const shown = month ? (day ? eventsOnDay(upcoming, day) : upcoming.filter(e => cells.some(c => c && eventsOnDay([e], c).length))) : upcoming;
  const months = Array.from(new Set(upcoming.map(e => new Date(e.starts_at).toLocaleDateString("es-ES", { month: "long", year: "numeric" }))));
  return <div className="mx-auto max-w-4xl px-4 py-6">
    <header className="mb-8 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><Link to="/" className="min-w-0"><Logo /></Link><Button asChild size="sm" variant="outline"><Link to="/auth">Entrar</Link></Button></header>
    <h1 className="font-display text-3xl font-bold">Calendario de eventos</h1>
    <p className="mt-1 text-muted-foreground">Competiciones, carreras y quedadas abiertas a toda la comunidad.</p>
    <div className="mt-5 flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center sm:justify-between">
      <p className="flex min-w-0 items-start gap-2 text-sm"><Megaphone className="mt-0.5 h-5 w-5 shrink-0 text-primary" /><span><span className="font-semibold">¿Organizas una competición o una carrera?</span> Envíanosla y la revisamos para incluirla en el calendario.</span></p>
      <Button asChild className="shrink-0"><Link to="/eventos/proponer">Proponer un evento</Link></Button>
    </div>
    <div className="mt-5 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <Input aria-label="Buscar evento" placeholder="Buscar por nombre o ciudad…" value={s.q ?? ""} onChange={e => set({ q: e.target.value })} className="w-full sm:w-64" />
      <Select value={s.tipo ?? "all"} onValueChange={v => set({ tipo: v === "all" ? "" : v })}><SelectTrigger aria-label="Tipo de evento" className="w-full sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos los tipos</SelectItem>{Object.entries(EVENT_KIND_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
      <Select value={s.formato ?? "all"} onValueChange={v => set({ formato: v === "all" ? "" : v })}><SelectTrigger aria-label="Formato" className="w-full sm:w-44"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos los formatos</SelectItem>{Object.entries(EVENT_FORMAT_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
      <div className="grid grid-cols-2 gap-2 sm:ml-auto sm:flex">
        <Button size="sm" variant={month ? "secondary" : "default"} aria-pressed={!month} onClick={() => set({ vista: "", dia: "" })}><List className="mr-1 h-4 w-4" />Lista</Button>
        <Button size="sm" variant={month ? "default" : "secondary"} aria-pressed={month} onClick={() => set({ vista: "mes" })}><CalendarDays className="mr-1 h-4 w-4" />Mes</Button>
      </div>
    </div>
    {isError && <p role="alert" className="mt-6 text-sm text-destructive">No se pudo cargar el calendario. Vuelve a intentarlo en unos minutos.</p>}
    {isPending && <p className="mt-6 text-sm text-muted-foreground">Cargando…</p>}
    {!isPending && !isError && month && <section className="mt-6" aria-label="Calendario mensual">
      <div className="mb-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2">
        <Button size="icon" variant="outline" aria-label="Mes anterior" onClick={() => set({ mes: shiftMonth(ym, -1), dia: "" })}><ChevronLeft className="h-4 w-4" /></Button>
        <h2 className="truncate text-center font-semibold capitalize">{monthTitle(ym)}</h2>
        <Button size="icon" variant="outline" aria-label="Mes siguiente" onClick={() => set({ mes: shiftMonth(ym, 1), dia: "" })}><ChevronRight className="h-4 w-4" /></Button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">{["L", "M", "X", "J", "V", "S", "D"].map(d => <span key={d} className="py-1">{d}</span>)}</div>
      <div className="grid grid-cols-7 gap-1">{cells.map((c, i) => {
        if (!c) return <span key={`gap-${i}`} />;
        const n = eventsOnDay(upcoming, c).length, on = day === c;
        return <button key={c} type="button" disabled={!n} aria-pressed={on} aria-label={`${Number(c.slice(8))}${n ? `, ${n} ${n === 1 ? "evento" : "eventos"}` : ""}`} onClick={() => set({ dia: on ? "" : c })}
          className={cn("flex aspect-square flex-col items-center justify-center rounded-md border text-sm", on ? "border-primary bg-primary text-primary-foreground" : n ? "border-border bg-card font-semibold hover:border-primary" : "border-transparent text-muted-foreground", c === dayKey(now) && !on && "ring-1 ring-primary")}>
          {Number(c.slice(8))}{n > 0 && <span className={cn("mt-0.5 h-1.5 w-1.5 rounded-full", on ? "bg-primary-foreground" : "bg-primary")} />}
        </button>;
      })}</div>
      <h3 className="mb-3 mt-6 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{day ? new Date(`${day}T12:00:00`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long" }) : "Eventos del mes"}</h3>
      {!shown.length && <p className="text-sm text-muted-foreground">No hay eventos en estas fechas.</p>}
      <div className="grid gap-3 sm:grid-cols-2">{shown.map(e => <EventCard key={e.id} e={e} to="public" />)}</div>
    </section>}
    {!isPending && !isError && !month && <>
      {!upcoming.length && <p className="mt-6 text-sm text-muted-foreground">{events.length ? "Ningún evento coincide con la búsqueda." : "Todavía no hay eventos publicados."}</p>}
      {months.map(m => <section key={m} className="mt-8"><h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-muted-foreground">{m}</h2><div className="grid gap-3 sm:grid-cols-2">{upcoming.filter(e => new Date(e.starts_at).toLocaleDateString("es-ES", { month: "long", year: "numeric" }) === m).map(e => <EventCard key={e.id} e={e} to="public" />)}</div></section>)}
    </>}
  </div>;
}
