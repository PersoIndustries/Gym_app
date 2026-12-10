import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, ChevronRight, HeartPulse } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InfoHelp } from "@/components/InfoHelp";
import { classUsageQuery, healthNoteQuery } from "@/lib/data/gym";
import { attendanceOutcome, madridMonth, monthUsed, monthWindow, OUTCOME_LABEL, type Outcome } from "@/lib/access/usage";
import { cn } from "@/lib/utils";

const TONE: Record<Outcome, string> = { attended: "border-success/40 text-success", missed: "border-destructive/40 text-destructive", upcoming: "border-primary/40 text-primary", unmarked: "text-muted-foreground", waitlist: "text-muted-foreground", declined: "text-muted-foreground", cancelled: "text-muted-foreground" };

/** Ficha de un socio para el equipo: salud, cupo del mes e historial de clases. */
export function MemberSheet({ tenantId, member, onClose }: { tenantId: string; member: { user_id: string; name: string; plans: { name: string; monthly: number | null; classes: boolean }[] } | null; onClose: () => void }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const w = monthWindow(month, month);
  const { data: rows = [], isLoading, isError } = useQuery(classUsageQuery(tenantId, member?.user_id, w.from, w.to, !!member));
  const note = useQuery({ ...healthNoteQuery(member?.user_id), enabled: !!member });
  const key = madridMonth(month);
  const list = rows.filter(r => madridMonth(r.starts_at) === key);
  const used = monthUsed(rows, key);
  const count = (o: Outcome) => list.filter(r => attendanceOutcome(r) === o).length;
  const withClasses = (member?.plans ?? []).filter(p => p.classes);
  const limit = withClasses.length === 0 || withClasses.some(p => p.monthly === null) ? null : withClasses.reduce((s, p) => s + (p.monthly ?? 0), 0);
  const fmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return <Dialog open={!!member} onOpenChange={o => { if (!o) onClose(); }}><DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
    <DialogHeader><DialogTitle className="break-words">{member?.name}</DialogTitle><DialogDescription>{member?.plans.length ? member.plans.map(p => p.name).join(" · ") : "Sin cuota activa"}</DialogDescription></DialogHeader>
    <section className="rounded-lg border border-border p-3">
      <div className="flex items-center gap-1"><h3 className="flex items-center gap-2 text-sm font-semibold"><HeartPulse className="h-4 w-4 text-warning" />Lesiones y salud</h3><InfoHelp label="Lesiones y salud">Lo escribe el socio en su perfil. Solo lo ve el equipo del gimnasio.</InfoHelp></div>
      {note.isError ? <p role="alert" className="mt-1 text-sm text-destructive">No se pudo cargar.</p> : <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{note.isLoading ? "Cargando…" : note.data || "No ha indicado nada."}</p>}
    </section>
    <section>
      <div className="flex items-center justify-between gap-2"><Button size="icon" variant="ghost" aria-label="Mes anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></Button><h3 className="text-sm font-semibold capitalize">{month.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</h3><Button size="icon" variant="ghost" aria-label="Mes siguiente" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></Button></div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold">{used}{limit !== null && <span className="text-sm font-normal text-muted-foreground"> / {limit}</span>}</p><p className="text-xs text-muted-foreground">{limit !== null ? "Clases del cupo" : "Clases contadas"}</p></div>
        <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold text-success">{count("attended")}</p><p className="text-xs text-muted-foreground">Asistió</p></div>
        <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold text-destructive">{count("missed")}</p><p className="text-xs text-muted-foreground">Faltó</p></div>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">El cupo cuenta las reservas y la lista de espera del mes, también las faltas. No cuentan «No voy» ni las clases canceladas.</p>
    </section>
    <section>
      {isError && <p role="alert" className="text-sm text-destructive">No se pudo cargar el historial.</p>}
      {isLoading && <p className="text-sm text-muted-foreground">Cargando clases…</p>}
      {!isLoading && !isError && list.length === 0 && <p className="py-3 text-sm text-muted-foreground">Sin clases este mes.</p>}
      <ul className="space-y-1.5">{list.map(r => { const o = attendanceOutcome(r); return <li key={r.class_id}><Link to="/class/$classId" params={{ classId: r.class_id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm hover:border-primary"><span className="min-w-0"><span className="block truncate font-medium">{r.title}</span><span className="block text-xs capitalize text-muted-foreground">{fmt(r.starts_at)}</span></span><Badge variant="outline" className={cn("shrink-0", TONE[o])}>{OUTCOME_LABEL[o]}</Badge></Link></li>; })}</ul>
    </section>
  </DialogContent></Dialog>;
}
