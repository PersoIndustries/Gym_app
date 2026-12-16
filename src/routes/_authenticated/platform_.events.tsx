import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Eye, EyeOff, Mail, Phone, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { EventEditor } from "@/components/events/EventEditor";
import { fmtEventDate } from "@/components/events/EventCard";
import { OwnershipModeration } from "@/components/events/EventOwnership";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { deleteEvent, deleteProposal, eventInboxQuery, moderateEvent, platformEventsQuery, proposalsQuery, reviewProposal, type EventProposal, type ProposalPublishPatch } from "@/lib/data/events";
import { EVENT_FORMAT_LABEL, EVENT_KIND_LABEL, EVENT_STATUS_LABEL, filterEvents, proposalError } from "@/lib/access/events";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";

type Search = { tab?: string; q?: string; estado?: string; nivel?: string };
const str = (v: unknown) => (typeof v === "string" && v ? v.slice(0, 80) : undefined);

export const Route = createFileRoute("/_authenticated/platform_/events")({
  head: pageHead("Eventos de la plataforma", "Revisión, edición y borrado de eventos, propuestas externas y autorías."),
  validateSearch: (s: Record<string, unknown>): Search => {
    const o: Search = {};
    const tab = str(s["tab"]), q = str(s["q"]), estado = str(s["estado"]), nivel = str(s["nivel"]);
    if (tab) o.tab = tab;
    if (q) o.q = q;
    if (estado) o.estado = estado;
    if (nivel) o.nivel = nivel;
    return o;
  },
  component: PlatformEvents,
});

const LEVELS: Record<string, string> = { official: "Oficial Meowscle", external: "Externo", community: "De un gimnasio, para todos", box: "Privado de un gimnasio" };
const PROPOSAL_STATUS: Record<string, string> = { pending: "Pendiente", approved: "Aprobada", rejected: "Rechazada" };
const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");
const levelOf = (e: { origin: string; scope: string }) => (e.origin !== "gym" ? e.origin : e.scope === "community" ? "community" : "box");

function PlatformEvents() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  if (platformRole !== "super_admin") return <Navigate to="/platform" />;
  return <Console />;
}

function Console() {
  const { tab = "eventos" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: inbox } = useQuery(eventInboxQuery(true));
  const count = (n: number | undefined) => (n ? <span className="ml-1.5 rounded-full bg-primary px-1.5 text-xs font-semibold text-primary-foreground">{n}</span> : null);
  return <ConsoleShell title="Eventos" subtitle="Eventos de la comunidad, propuestas de organizadores y autorías" action={<EventEditor tenant={null} />}>
    <Tabs value={["eventos", "propuestas", "autorias"].includes(tab) ? tab : "eventos"} onValueChange={v => void navigate({ to: ".", replace: true, search: v === "eventos" ? {} : { tab: v } })}>
      <TabsList className="grid w-full grid-cols-3 sm:inline-grid sm:w-auto">
        <TabsTrigger value="eventos">Eventos{count(inbox?.review)}</TabsTrigger>
        <TabsTrigger value="propuestas">Propuestas{count(inbox?.proposals)}</TabsTrigger>
        <TabsTrigger value="autorias">Autorías{count(inbox?.claims)}</TabsTrigger>
      </TabsList>
      <TabsContent value="eventos" className="pt-4"><EventsTab /></TabsContent>
      <TabsContent value="propuestas" className="pt-4"><ProposalsTab /></TabsContent>
      <TabsContent value="autorias"><OwnershipModeration /></TabsContent>
    </Tabs>
  </ConsoleShell>;
}

/** Motivo de rechazo: lo lee quien envió el evento o la propuesta. */
function RejectDialog({ title, hint, pending, onClose, onReject }: { title: string | null; hint: string; pending: boolean; onClose: () => void; onReject: (note: string | null) => void }) {
  const [note, setNote] = useState("");
  return <Dialog open={title !== null} onOpenChange={o => { if (!o) { onClose(); setNote(""); } }}><DialogContent>
    <DialogHeader><DialogTitle className="break-words">Rechazar «{title}»</DialogTitle></DialogHeader>
    <label className="text-sm">Motivo (opcional)<Textarea value={note} maxLength={500} onChange={e => setNote(e.target.value)} /></label>
    <p className="text-xs text-muted-foreground">{hint}</p>
    <Button variant="destructive" disabled={pending} onClick={() => { onReject(note.trim() || null); setNote(""); }}>Rechazar</Button>
  </DialogContent></Dialog>;
}
function ConfirmDelete({ title, text, pending, onClose, onConfirm }: { title: string | null; text: string; pending: boolean; onClose: () => void; onConfirm: () => void }) {
  return <AlertDialog open={title !== null} onOpenChange={o => { if (!o) onClose(); }}><AlertDialogContent>
    <AlertDialogHeader><AlertDialogTitle className="break-words">¿Eliminar «{title}»?</AlertDialogTitle><AlertDialogDescription>{text}</AlertDialogDescription></AlertDialogHeader>
    <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction disabled={pending} onClick={ev => { ev.preventDefault(); onConfirm(); }}>Eliminar</AlertDialogAction></AlertDialogFooter>
  </AlertDialogContent></AlertDialog>;
}

function EventsTab() {
  const qc = useQueryClient();
  const { q = "", estado = "", nivel = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const set = (k: "q" | "estado" | "nivel", v: string) => void navigate({ to: ".", replace: true, search: prev => { const next = { ...prev }; if (v) next[k] = v; else delete next[k]; return next; } });
  const { data = [], isLoading, isError } = useQuery(platformEventsQuery());
  const [reject, setReject] = useState<{ id: string; title: string } | null>(null);
  const [remove, setRemove] = useState<{ id: string; title: string } | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["community-events"] }); void qc.invalidateQueries({ queryKey: ["community-event"] }); };
  const m = useMutation({ mutationFn: ({ id, ...patch }: { id: string; status?: string; featured?: boolean; review_note?: string | null; notify_on_publish?: boolean }) => moderateEvent(id, patch), onSuccess: () => { refresh(); setReject(null); }, onError: err });
  const del = useMutation({ mutationFn: deleteEvent, onSuccess: () => { refresh(); setRemove(null); toast.success("Evento eliminado"); }, onError: err });
  const rows = filterEvents(data, { q }).filter(e => (!estado || e.status === estado) && (!nivel || levelOf(e) === nivel)).sort((a, b) => Number(b.status === "review") - Number(a.status === "review"));
  return <>
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap">
      <Input aria-label="Buscar evento" placeholder="Buscar por nombre o lugar…" value={q} onChange={e => set("q", e.target.value)} className="w-full sm:w-72" />
      <Select value={estado || "all"} onValueChange={v => set("estado", v === "all" ? "" : v)}><SelectTrigger aria-label="Estado" className="w-full sm:w-52"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos los estados</SelectItem>{Object.entries(EVENT_STATUS_LABEL).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
      <Select value={nivel || "all"} onValueChange={v => set("nivel", v === "all" ? "" : v)}><SelectTrigger aria-label="Nivel" className="w-full sm:w-56"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos los niveles</SelectItem>{Object.entries(LEVELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
    </div>
    {isError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar los eventos.</p>}
    {isLoading && <p className="text-sm text-muted-foreground">Cargando…</p>}
    {!isLoading && !isError && !rows.length && <p className="text-sm text-muted-foreground">{data.length ? "Ningún evento coincide con los filtros." : "Todavía no hay eventos."}</p>}
    <ul className="space-y-3">{rows.map(e => {
      const level = levelOf(e), gym = e.tenants?.name;
      return <li key={e.id} className="rounded-xl border border-border bg-card p-4">
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
          <div className="min-w-0">
            <p className="break-words font-semibold">{e.featured && <Star className="mr-1 inline h-4 w-4 text-primary" aria-label="Destacado" />}{e.title}</p>
            <p className="text-sm text-muted-foreground">{fmtEventDate(e)}{e.location ? ` · ${e.location}` : ""}</p>
            <p className="text-xs text-muted-foreground">{LEVELS[level]}{gym ? ` · ${level === "external" ? "pedido por " : ""}${gym}` : ""} · {EVENT_KIND_LABEL[e.kind] ?? e.kind} · {EVENT_FORMAT_LABEL[e.format] ?? e.format}</p>
            {e.status === "rejected" && e.review_note && <p className="mt-1 break-words text-xs text-destructive">Motivo: {e.review_note}</p>}
          </div>
          <Badge variant={e.status === "published" ? "default" : e.status === "review" ? "secondary" : "outline"}>{EVENT_STATUS_LABEL[e.status] ?? e.status}</Badge>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {e.status === "review" && <>
            <Button size="sm" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "published", notify_on_publish: true })}>Aprobar y avisar</Button>
            <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "published", notify_on_publish: false })}>Aprobar sin avisar</Button>
            <Button size="sm" variant="secondary" onClick={() => setReject({ id: e.id, title: e.title })}>Rechazar</Button>
          </>}
          {level !== "box" && ["published", "hidden", "rejected"].includes(e.status) && <>
            {e.status === "published"
              ? <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "hidden" })}><EyeOff className="mr-1 h-4 w-4" />Ocultar</Button>
              : <><Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "published", notify_on_publish: true })}><Eye className="mr-1 h-4 w-4" />Publicar y avisar</Button><Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, status: "published", notify_on_publish: false })}><Eye className="mr-1 h-4 w-4" />Publicar sin avisar</Button></>}
            <Button size="sm" variant="outline" disabled={m.isPending} onClick={() => m.mutate({ id: e.id, featured: !e.featured })}><Star className="mr-1 h-4 w-4" />{e.featured ? "Quitar destacado" : "Destacar"}</Button>
          </>}
          <EventEditor tenant={e.tenant_id} event={e} />
          <Button asChild size="sm" variant="ghost"><Link to="/events/$eventId" params={{ eventId: e.id }}>Ver</Link></Button>
          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemove({ id: e.id, title: e.title })}><Trash2 className="mr-1 h-4 w-4" />Eliminar</Button>
        </div>
      </li>;
    })}</ul>
    <RejectDialog title={reject?.title ?? null} hint="El gimnasio que lo envió verá este motivo." pending={m.isPending} onClose={() => setReject(null)} onReject={note => reject && m.mutate({ id: reject.id, status: "rejected", review_note: note })} />
    <ConfirmDelete title={remove?.title ?? null} text="Se borrará el evento junto con sus actividades y las respuestas de quienes se apuntaron. No se puede deshacer." pending={del.isPending} onClose={() => setRemove(null)} onConfirm={() => remove && del.mutate(remove.id)} />
  </>;
}

const localDt = (iso: string) => {
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
};

type ApproveForm = Omit<ProposalPublishPatch, "notify">;

function ApproveProposalDialog({
  proposal,
  pending,
  onClose,
  onPublish,
}: {
  proposal: EventProposal | null;
  pending: boolean;
  onClose: () => void;
  onPublish: (patch: ProposalPublishPatch) => void;
}) {
  const [f, setF] = useState<ApproveForm | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const open = proposal !== null;

  useEffect(() => {
    if (!proposal) { setF(null); setFormError(null); return; }
    setF({
      title: proposal.title,
      kind: proposal.kind,
      format: proposal.format,
      starts_at: localDt(proposal.starts_at),
      ends_at: localDt(proposal.ends_at),
      location: proposal.location,
      url: proposal.url ?? "",
      description: proposal.description ?? "",
    });
    setFormError(null);
  }, [proposal]);

  const publish = (notify: boolean) => {
    if (!proposal || !f) return;
    const problem = proposalError({
      ...f,
      organization: proposal.organization ?? "",
      contact_name: proposal.contact_name,
      contact_email: proposal.contact_email,
      contact_phone: proposal.contact_phone ?? "",
    }, new Date());
    if (problem) { setFormError(problem); return; }
    setFormError(null);
    onPublish({ ...f, notify });
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader><DialogTitle className="break-words">Revisar y publicar</DialogTitle></DialogHeader>
        {proposal && f && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">Puedes corregir el evento antes de publicarlo. El contacto del organizador no se publica.</p>
            <label className="block text-sm">Título<Input value={f.title} maxLength={120} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">Tipo<Select value={f.kind} onValueChange={(kind) => setF({ ...f, kind })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_KIND_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>
              <label className="block text-sm">Formato<Select value={f.format} onValueChange={(format) => setF({ ...f, format })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_FORMAT_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>
              <label className="block text-sm">Inicio<Input type="datetime-local" value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} /></label>
              <label className="block text-sm">Fin<Input type="datetime-local" value={f.ends_at} onChange={(e) => setF({ ...f, ends_at: e.target.value })} /></label>
            </div>
            <label className="block text-sm">Lugar<Input value={f.location} maxLength={200} onChange={(e) => setF({ ...f, location: e.target.value })} /></label>
            <label className="block text-sm">Enlace (https)<Input type="url" value={f.url} maxLength={500} onChange={(e) => setF({ ...f, url: e.target.value })} /></label>
            <label className="block text-sm">Descripción<Textarea rows={4} value={f.description} maxLength={5000} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="font-medium">{proposal.contact_name}{proposal.organization ? ` · ${proposal.organization}` : ""}</p>
              <p className="text-xs text-muted-foreground">{proposal.contact_email}{proposal.contact_phone ? ` · ${proposal.contact_phone}` : ""}</p>
            </div>
            {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            <p className="text-xs text-muted-foreground">Al publicar, ¿avisamos a toda la comunidad en la campanita?</p>
            <div className="flex flex-wrap gap-2">
              <Button disabled={pending} onClick={() => publish(true)}>Publicar y avisar</Button>
              <Button variant="outline" disabled={pending} onClick={() => publish(false)}>Publicar sin avisar</Button>
              <Button variant="ghost" disabled={pending} onClick={onClose}>Cancelar</Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function ProposalsTab() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError } = useQuery(proposalsQuery());
  const [reject, setReject] = useState<{ id: string; title: string } | null>(null);
  const [remove, setRemove] = useState<{ id: string; title: string } | null>(null);
  const [approve, setApprove] = useState<EventProposal | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["community-events"] }); void qc.invalidateQueries({ queryKey: ["community-event"] }); };
  const review = useMutation({
    mutationFn: (v: { id: string; approve: boolean; note: string | null; patch?: ProposalPublishPatch }) => reviewProposal(v.id, v.approve, v.note, v.patch),
    onSuccess: (_d, v) => {
      refresh();
      setReject(null);
      setApprove(null);
      toast.success(
        v.approve
          ? (v.patch?.notify === false ? "Publicado sin avisar a la comunidad" : "Publicado y avisada la comunidad")
          : "Propuesta rechazada",
      );
    },
    onError: err,
  });
  const del = useMutation({ mutationFn: deleteProposal, onSuccess: () => { refresh(); setRemove(null); toast.success("Propuesta eliminada"); }, onError: err });
  const rows = [...data].sort((a, b) => Number(b.status === "pending") - Number(a.status === "pending"));
  return <>
    <p className="mb-4 text-sm text-muted-foreground">Llegan desde el formulario público del calendario. Al aprobar puedes editar el evento y elegir si avisar a la comunidad.</p>
    {isError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar las propuestas.</p>}
    {isLoading && <p className="text-sm text-muted-foreground">Cargando…</p>}
    {!isLoading && !isError && !rows.length && <p className="text-sm text-muted-foreground">Todavía no ha llegado ninguna propuesta.</p>}
    <ul className="space-y-3">{rows.map(p => <li key={p.id} className="rounded-xl border border-border bg-card p-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
        <div className="min-w-0">
          <p className="break-words font-semibold">{p.title}</p>
          <p className="text-sm text-muted-foreground">{fmtEventDate(p)} · {p.location}</p>
          <p className="text-xs text-muted-foreground">{EVENT_KIND_LABEL[p.kind] ?? p.kind} · {EVENT_FORMAT_LABEL[p.format] ?? p.format} · recibida el {new Date(p.created_at).toLocaleDateString("es-ES")}</p>
        </div>
        <Badge variant={p.status === "pending" ? "secondary" : p.status === "approved" ? "default" : "outline"}>{PROPOSAL_STATUS[p.status] ?? p.status}</Badge>
      </div>
      {p.description && <p className="mt-2 line-clamp-4 whitespace-pre-line break-words text-sm">{p.description}</p>}
      {p.url && <a href={p.url} target="_blank" rel="noreferrer" className="mt-2 inline-flex max-w-full items-center gap-1 text-sm text-primary"><ExternalLink className="h-4 w-4 shrink-0" /><span className="truncate">{p.url}</span></a>}
      <div className="mt-3 rounded-lg bg-muted/50 p-3 text-sm">
        <p className="break-words font-medium">{p.contact_name}{p.organization ? ` · ${p.organization}` : ""}</p>
        <div className="mt-1 flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-4">
          <a href={`mailto:${p.contact_email}`} className="inline-flex min-w-0 items-center gap-1 text-primary"><Mail className="h-4 w-4 shrink-0" /><span className="truncate">{p.contact_email}</span></a>
          {p.contact_phone && <a href={`tel:${p.contact_phone.replace(/[^0-9+]/g, "")}`} className="inline-flex items-center gap-1 text-primary"><Phone className="h-4 w-4 shrink-0" />{p.contact_phone}</a>}
        </div>
      </div>
      {p.status === "rejected" && p.review_note && <p className="mt-2 break-words text-xs text-destructive">Motivo: {p.review_note}</p>}
      <div className="mt-3 flex flex-wrap items-center gap-2">
        {p.status === "pending" && <><Button size="sm" disabled={review.isPending} onClick={() => setApprove(p)}>Revisar y publicar</Button><Button size="sm" variant="secondary" onClick={() => setReject({ id: p.id, title: p.title })}>Rechazar</Button></>}
        {p.event_id && <Button asChild size="sm" variant="outline"><Link to="/events/$eventId" params={{ eventId: p.event_id }}>Ver evento</Link></Button>}
        <Button size="sm" variant="ghost" className="text-destructive" onClick={() => setRemove({ id: p.id, title: p.title })}><Trash2 className="mr-1 h-4 w-4" />Eliminar</Button>
      </div>
    </li>)}</ul>
    <ApproveProposalDialog
      proposal={approve}
      pending={review.isPending}
      onClose={() => setApprove(null)}
      onPublish={(patch) => approve && review.mutate({ id: approve.id, approve: true, note: null, patch })}
    />
    <RejectDialog title={reject?.title ?? null} hint="El motivo queda guardado para tu referencia; no se envía ningún correo al organizador." pending={review.isPending} onClose={() => setReject(null)} onReject={note => reject && review.mutate({ id: reject.id, approve: false, note })} />
    <ConfirmDelete title={remove?.title ?? null} text="Se borra la propuesta y sus datos de contacto. Si ya se publicó, el evento se mantiene." pending={del.isPending} onClose={() => setRemove(null)} onConfirm={() => remove && del.mutate(remove.id)} />
  </>;
}
