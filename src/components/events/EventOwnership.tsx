import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { BadgeCheck, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InfoHelp } from "@/components/InfoHelp";
import { ownershipClaimsQuery, ownershipQueueQuery } from "@/lib/data/organizer";
import { requestOwnership, reviewOwnership, saveOwnedEvent } from "@/lib/data/organizer.functions";
import type { CommunityEvent } from "@/lib/data/events";

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");
const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };

export function OwnershipRequest({ eventId, tenantId }: { eventId: string; tenantId: string }) {
  const qc = useQueryClient();
  const { data = [], isError } = useQuery(ownershipClaimsQuery());
  const claim = data.find(c => c.event_id === eventId);
  const send = useServerFn(requestOwnership);
  const [open, setOpen] = useState(false);
  const [evidence, setEvidence] = useState("");
  const [url, setUrl] = useState("");
  const m = useMutation({ mutationFn: () => send({ data: { event: eventId, tenant: tenantId, evidence, url } }), onSuccess: () => { qc.invalidateQueries({ queryKey: ["ownership-claims"] }); setOpen(false); toast.success("Solicitud enviada a Meowscle"); }, onError: err });
  if (isError) return <p role="alert" className="text-sm text-destructive">No se pudo consultar tu solicitud de autoría.</p>;
  if (claim?.status === "approved") return <span className="inline-flex items-center gap-1 text-sm text-success"><BadgeCheck className="h-4 w-4" />Organizador confirmado</span>;
  if (claim?.status === "pending") return <span className="text-sm text-muted-foreground">Autoría en revisión por Meowscle</span>;
  return <>
    <Button size="sm" variant="outline" onClick={() => setOpen(true)}><ShieldCheck className="mr-1 h-4 w-4" />Solicitar autoría</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Solicitar autoría del evento</DialogTitle></DialogHeader>
      {claim?.status === "rejected" && <p className="text-sm text-destructive">Solicitud rechazada{claim.review_note ? `: ${claim.review_note}` : ""}</p>}
      <label className="text-sm">Tu relación con la organización<Textarea value={evidence} maxLength={2000} onChange={e => setEvidence(e.target.value)} /></label>
      <label className="text-sm">Enlace que acredita la autoría<Input type="url" placeholder="https://" value={url} maxLength={500} onChange={e => setUrl(e.target.value)} /></label>
      <div className="flex items-center gap-2 text-sm">Revisión por Meowscle<InfoHelp label="Autoría del evento">Meowscle comprueba el justificante antes de darte acceso. La autoría solo permite gestionar este evento y sus actividades oficiales, nunca los datos privados de otros gimnasios.</InfoHelp></div>
      <Button disabled={m.isPending || evidence.trim().length < 20 || !url.startsWith("https://")} onClick={() => m.mutate()}>Enviar solicitud</Button>
    </DialogContent></Dialog>
  </>;
}

export function OwnershipModeration() {
  const qc = useQueryClient();
  const { data = [], isError, isLoading } = useQuery(ownershipQueueQuery());
  const review = useServerFn(reviewOwnership);
  const [selected, setSelected] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const m = useMutation({ mutationFn: (approve: boolean) => { if (!selected) throw new Error("Selecciona una solicitud"); return review({ data: { claim: selected, approve, note: note.trim() || null } }); }, onSuccess: () => { for (const key of ["ownership-queue", "ownership-claims", "organizer-events", "event-activities"]) qc.invalidateQueries({ queryKey: [key] }); setSelected(null); setNote(""); toast.success("Solicitud resuelta"); }, onError: err });
  const c = data.find(c => c.id === selected);
  return <section className="mt-8 border-t border-border pt-6"><h2 className="mb-3 text-lg font-semibold">Solicitudes de autoría</h2>
    {isError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar las solicitudes.</p>}
    {isLoading && <p className="text-sm text-muted-foreground">Cargando…</p>}
    {!isLoading && !isError && !data.length && <p className="text-sm text-muted-foreground">No hay solicitudes pendientes.</p>}
    <ul className="divide-y divide-border">{data.map(c => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-words font-medium">{c.event_title}</p><p className="text-sm text-muted-foreground">{c.applicant ?? "Solicitante"} · {c.gym}</p></div><Button size="sm" variant="outline" onClick={() => { setSelected(c.id); setNote(""); }}>Revisar</Button></li>)}</ul>
    <Dialog open={!!c} onOpenChange={open => { if (!open) setSelected(null); }}><DialogContent><DialogHeader><DialogTitle>{c?.event_title}</DialogTitle></DialogHeader>
      <p className="text-sm">{c?.applicant} · {c?.gym}</p><p className="whitespace-pre-line break-words text-sm">{c?.evidence}</p>
      {c && <Button asChild variant="outline"><a href={c.evidence_url} target="_blank" rel="noreferrer"><ExternalLink className="mr-2 h-4 w-4" />Ver justificante</a></Button>}
      <label className="text-sm">Nota para el solicitante<Textarea value={note} maxLength={2000} onChange={e => setNote(e.target.value)} /></label>
      <div className="flex gap-2"><Button disabled={m.isPending} onClick={() => m.mutate(true)}>Aprobar autoría</Button><Button variant="destructive" disabled={m.isPending} onClick={() => m.mutate(false)}>Rechazar</Button></div>
    </DialogContent></Dialog>
  </section>;
}

export function OwnedEventEditor({ event }: { event: CommunityEvent }) {
  const qc = useQueryClient();
  const send = useServerFn(saveOwnedEvent);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: event.title, description: event.description ?? "", location: event.location ?? "", url: event.url ?? "", start: local(event.starts_at), end: local(event.ends_at) });
  const m = useMutation({ mutationFn: () => send({ data: { event: event.id, title: f.title, description: f.description || null, location: f.location || null, url: f.url || null, start: new Date(f.start).toISOString(), end: new Date(f.end).toISOString() } }), onSuccess: () => { for (const key of ["organizer-events", "community-event", "community-events"]) qc.invalidateQueries({ queryKey: [key] }); setOpen(false); toast.success("Evento guardado"); }, onError: err });
  return <><Button size="sm" variant="outline" onClick={() => setOpen(true)}>Editar información</Button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogHeader><DialogTitle>Información del evento</DialogTitle></DialogHeader>
      <label className="text-sm">Título<Input value={f.title} maxLength={120} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <label className="text-sm">Descripción<Textarea value={f.description} maxLength={5000} onChange={e => setF({ ...f, description: e.target.value })} /></label>
      <label className="text-sm">Lugar<Input value={f.location} maxLength={200} onChange={e => setF({ ...f, location: e.target.value })} /></label>
      <label className="text-sm">Inscripción<Input type="url" value={f.url} maxLength={500} onChange={e => setF({ ...f, url: e.target.value })} /></label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-sm">Inicio<Input type="datetime-local" value={f.start} onChange={e => setF({ ...f, start: e.target.value })} /></label><label className="text-sm">Fin<Input type="datetime-local" value={f.end} onChange={e => setF({ ...f, end: e.target.value })} /></label></div>
      <Button disabled={m.isPending || !f.title.trim() || !f.start || !f.end} onClick={() => m.mutate()}>Guardar</Button>
    </DialogContent></Dialog>
  </>;
}