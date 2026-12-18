import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronDown, Download } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { classTime, groupByDay, monthTitle, type CoachMonthStats } from "@/lib/access/coach-stats";
import { useSession } from "@/lib/auth/session";
import { coachStatsQuery } from "@/lib/data/coach-stats";
import { deliverFile } from "@/lib/export/answers";
import { coachStatsFileName, coachStatsPdf, coachStatsXlsx } from "@/lib/export/coach-stats";
import { cn } from "@/lib/utils";

export function CoachStats() {
  const { tenantId, tenantName, user } = useSession();
  const q = useQuery(coachStatsQuery(tenantId, user?.id, true));
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState<"xlsx" | "pdf" | null>(null);
  const data = q.data ?? [];
  const cur = data[0];

  const exportAs = async (ext: "xlsx" | "pdf") => {
    if (!data.length) return;
    setBusy(ext);
    try { await deliverFile(ext === "xlsx" ? await coachStatsXlsx(data) : await coachStatsPdf(data, tenantName ?? "Gimnasio"), coachStatsFileName(ext)); }
    catch { toast.error("No se pudo crear el archivo. Inténtalo de nuevo."); }
    finally { setBusy(null); }
  };

  if (q.isError) return <p role="alert" className="text-destructive">No se pudieron cargar tus datos.</p>;
  if (!cur) return <p className="text-sm text-muted-foreground">Cargando…</p>;
  const avg = cur.done ? Math.round((cur.attendees / cur.done) * 10) / 10 : 0;
  const occ = cur.capacity ? Math.round((cur.attendees / cur.capacity) * 100) : 0;

  return (
    <div>
      <div className="mb-3 grid grid-cols-2 gap-2">
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void exportAs("xlsx")}><Download className="h-4 w-4" />{busy === "xlsx" ? "Creando…" : "Excel"}</Button>
        <Button variant="outline" size="sm" disabled={busy !== null} onClick={() => void exportAs("pdf")}><Download className="h-4 w-4" />{busy === "pdf" ? "Creando…" : "PDF"}</Button>
      </div>
      <div className="grid grid-cols-2 gap-3">
        {[["Clases impartidas este mes", cur.done], ["Pendientes este mes", cur.pending], ["Media de asistentes", avg], ["Ocupación", `${occ}%`]].map(([l, v]) => (
          <div key={String(l)} className="rounded-xl border border-border bg-card p-4">
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className="mt-1 font-display text-2xl font-bold">{v}</p>
          </div>
        ))}
      </div>
      <h2 className="mt-6 mb-2 font-semibold">Histórico</h2>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {data.map((m) => <MonthRow key={m.from.toISOString()} m={m} open={open === m.from.toISOString()} onOpenChange={(v) => setOpen(v ? m.from.toISOString() : null)} />)}
      </ul>
      <p className="mt-2 text-xs text-muted-foreground">Cuenta las clases donde eres el profesor asignado. Pulsa un mes para verlas por días.</p>
    </div>
  );
}

function MonthRow({ m, open, onOpenChange }: { m: CoachMonthStats; open: boolean; onOpenChange: (open: boolean) => void }) {
  const days = groupByDay(m.classes);
  return (
    <li>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <CollapsibleTrigger className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left text-sm hover:bg-muted/40">
          <span>{monthTitle(m.from)}</span>
          <span className="flex items-center gap-2 text-muted-foreground">
            {m.done} clases · {m.attendees} asistentes
            <ChevronDown className={cn("h-4 w-4 transition-transform", open && "rotate-180")} />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent className="border-t border-border px-4 py-3">
          {days.length === 0 ? <p className="text-sm text-muted-foreground">No hay clases este mes.</p> : days.map((d) => (
            <section key={d.day} className="mb-3 last:mb-0">
              <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{d.label}</h3>
              <ul className="space-y-1.5">
                {d.classes.map((c) => (
                  <li key={c.id}>
                    <Link to="/class/$classId" params={{ classId: c.id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm hover:border-primary">
                      <span className="min-w-0">
                        <span className="block truncate font-medium">{c.title}</span>
                        <span className="block text-xs text-muted-foreground">{classTime(c.starts_at)}{c.status === "cancelled" ? " · Cancelada" : ""}</span>
                      </span>
                      <span className="shrink-0 text-right text-xs text-muted-foreground">
                        <span className="block font-medium text-foreground">{c.going} reservas</span>
                        {c.attended || c.absent ? `${c.attended} asist. · ${c.absent} faltas` : `${c.capacity} plazas`}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </CollapsibleContent>
      </Collapsible>
    </li>
  );
}
