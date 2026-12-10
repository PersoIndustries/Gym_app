import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronRight, Copy, ExternalLink, FileSpreadsheet, FileText, MapPin, Pencil, Plus, Trash2, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { InfoHelp } from "@/components/InfoHelp";
import { PersonAvatar } from "@/components/PersonAvatar";
import {
  activityAnswersQuery, activityAttendeesQuery, activityManagerOptionsQuery, activityManagersQuery, deleteActivity, eventActivitiesQuery, eventActivityInfoQuery, eventActivityRightsQuery,
  eventGymActivitiesQuery, myActivityAnswersQuery, saveActivity, setActivityAnswer, setActivityManager, type EventActivity,
} from "@/lib/data/events";
import { ACTIVITY_INTENT_LABEL, activityPartnerAllowed, canAnswerActivity, parseActivityLinks, type ActivityIntent } from "@/lib/access/events";
import { answersFileName, answersPdf, answersText, answersXlsx, deliverFile, type AnswerRow } from "@/lib/export/answers";
import { cn } from "@/lib/utils";

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");
const local = (iso: string) => { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 16); };
const fmtTime = (a: { starts_at: string; ends_at: string | null }) => {
  const day = new Date(a.starts_at).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short" });
  const hour = (iso: string) => new Date(iso).toLocaleTimeString("es-ES", { hour: "2-digit", minute: "2-digit" });
  return `${day} · ${hour(a.starts_at)}${a.ends_at ? `–${hour(a.ends_at)}` : ""}`;
};
type Row = EventActivity & { tenants: { name: string } | null };

/** Actividades de un evento: oficiales (del organizador) y de mi gimnasio. Los permisos los decide la base de datos. */
export function EventActivities({ eventId, eventStart, tenantId, userId, myIntent, managementOnly = false }: { eventId: string; eventStart: string; tenantId: string | null; userId: string | undefined; myIntent: string | null | undefined; managementOnly?: boolean }) {
  const { data: list = [] } = useQuery(eventActivitiesQuery(eventId));
  const { data: info = [] } = useQuery(eventActivityInfoQuery(eventId));
  const { data: managers = [] } = useQuery(activityManagersQuery(eventId));
  const { data: rights } = useQuery(eventActivityRightsQuery(eventId, tenantId));
  const { data: mine = [] } = useQuery(myActivityAnswersQuery(eventId, userId));
  const { data: gyms = [] } = useQuery(eventGymActivitiesQuery(eventId, !!rights?.official));
  if (!list.length && !rights?.official && !rights?.gym) return null;
  const canAnswer = canAnswerActivity(myIntent);
  return <section className="mt-5 border-b border-border pb-5">
    <div className="mb-2 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
      <h3 className="font-semibold">Actividades</h3>
      <div className="flex flex-wrap justify-end gap-2">
        {rights?.official && <ActivityEditor eventId={eventId} eventStart={eventStart} tenant={null} label="Actividad" />}
        {rights?.gym && tenantId && <ActivityEditor eventId={eventId} eventStart={eventStart} tenant={tenantId} label="De mi gimnasio" />}
      </div>
    </div>
    {!list.length && <p className="text-sm text-muted-foreground">Todavía no hay actividades en este evento.</p>}
    {list.length > 0 && !canAnswer && tenantId && <p className="mb-2 text-xs text-muted-foreground">Marca «Voy» en el evento para apuntarte a sus actividades.</p>}
    <div className="space-y-2">{(list as Row[]).map(a => {
      const i = info.find(x => x.activity_id === a.id);
      if (managementOnly && !i?.can_edit && !i?.can_admin) return null;
      return <ActivityCard key={a.id} a={a} going={i?.going ?? 0} canEdit={!!i?.can_edit} canAdmin={!!i?.can_admin} eventId={eventId} eventStart={eventStart} tenantId={tenantId} userId={managementOnly ? undefined : userId} canAnswer={canAnswer} managers={managers.filter(m => m.activity_id === a.id)} answer={mine.find(m => m.activity_id === a.id) ?? null} />;
    })}</div>
    {gyms.length > 0 && <div className="mt-4 border-t border-border pt-3">
      <p className="text-sm font-medium">Actividades de gimnasios</p>
      <p className="mb-2 text-xs text-muted-foreground">Como organizador ves el gimnasio, el título y el horario para coordinarte. El resto es privado de cada gimnasio.</p>
      <ul className="space-y-1 text-sm">{gyms.map((g, k) => <li key={k} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><span className="truncate">{g.gym} · {g.title}</span><span className="text-muted-foreground">{fmtTime(g)}</span></li>)}</ul>
    </div>}
  </section>;
}

/** Exportar las respuestas a la pregunta: solo para quien gestiona la actividad (lo decide SQL). */
function AnswersExport({ eventId, activityId, title, question, enabled }: { eventId: string; activityId: string; title: string; question: string; enabled: boolean }) {
  const { data, isLoading, isError, refetch } = useQuery(activityAnswersQuery(eventId, activityId, enabled));
  const [busy, setBusy] = useState(false);
  const rows: AnswerRow[] = data ?? [];
  const sheet = { title, question, rows };
  const answered = rows.filter(r => r.answer?.trim()).length;
  const copy = async () => { try { await navigator.clipboard.writeText(answersText(sheet)); toast.success("Respuestas copiadas"); } catch { toast.error("No se pudo copiar"); } };
  const file = async (ext: "pdf" | "xlsx") => {
    setBusy(true);
    try { await deliverFile(await (ext === "pdf" ? answersPdf(sheet) : answersXlsx(sheet)), answersFileName(title, ext)); }
    catch { toast.error("No se pudo exportar"); } finally { setBusy(false); }
  };
  const off = !enabled || isLoading || isError || busy || rows.length === 0;
  return <div className="space-y-2 border-t border-border pt-3">
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-1"><p className="text-sm font-medium">Respuestas a la pregunta</p><InfoHelp label="Respuestas a la pregunta">Solo lo ven quienes gestionan la actividad. Incluye a todos los que asistirán; quien oculta su identidad sale como «Anónimo».</InfoHelp></div>
    <p className="text-xs text-muted-foreground">{isError ? "No se pudieron cargar las respuestas." : isLoading ? "Cargando…" : rows.length === 0 ? "Todavía no hay asistentes." : `${answered} de ${rows.length} han respondido.`}</p>
    {isError && <Button size="sm" variant="outline" onClick={() => void refetch()}>Reintentar</Button>}
    <div className="grid grid-cols-3 gap-2">
      <Button size="sm" variant="outline" disabled={off} onClick={copy}><Copy className="h-4 w-4" />Copiar</Button>
      <Button size="sm" variant="outline" disabled={off} onClick={() => file("pdf")}><FileText className="h-4 w-4" />PDF</Button>
      <Button size="sm" variant="outline" disabled={off} onClick={() => file("xlsx")}><FileSpreadsheet className="h-4 w-4" />Excel</Button>
    </div>
  </div>;
}

function ActivityCard({ a, going, canEdit, canAdmin, eventId, eventStart, tenantId, userId, canAnswer, answer, managers }: { managers: { full_name: string; avatar_url: string | null }[]; a: Row; going: number; canEdit: boolean; canAdmin: boolean; eventId: string; eventStart: string; tenantId: string | null; userId: string | undefined; canAnswer: boolean; answer: { intent: string; looking_for_partner: boolean; note: string | null; answer: string | null } | null }) {
  const qc = useQueryClient();
  const refresh = () => qc.invalidateQueries({ queryKey: ["event-activities", eventId] });
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState("");
  const [partner, setPartner] = useState(false); const [note, setNote] = useState("");
  useEffect(() => { setPartner(answer?.looking_for_partner ?? false); setNote(answer?.note ?? ""); setResponse(answer?.answer ?? ""); }, [answer]);
  const gymForAnswer = a.tenant_id ?? tenantId;
  const seePeople = !!gymForAnswer && (a.show_participants || canEdit);
  const { data: people = [] } = useQuery(activityAttendeesQuery(eventId, a.id, gymForAnswer, open && seePeople));
  const save = useMutation({
    mutationFn: (p: { intent: ActivityIntent; partner: boolean }) => { if (!gymForAnswer || !userId) throw new Error("Inicia sesión"); const seeking = activityPartnerAllowed(a) && p.intent === "going" && p.partner; return setActivityAnswer(a.id, gymForAnswer, userId, { intent: p.intent, looking_for_partner: seeking, note: seeking ? note.trim() || null : null, answer: a.question && p.intent === "going" ? response.trim() || null : null }); },
    onSuccess: () => { refresh(); toast.success("Guardado"); }, onError: err,
  });
  const del = useMutation({ mutationFn: () => deleteActivity(a.id), onSuccess: () => { setOpen(false); refresh(); }, onError: err });
  const origin = a.tenant_id ? (a.tenants?.name ?? "Tu gimnasio") : "Oficial";
  const mine = answer?.intent === "going" || answer?.intent === "not_going" ? answer.intent : null;
  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label={`Ver actividad: ${a.title}`} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-border bg-card p-3 text-left transition-colors hover:border-primary/50 focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden">
      <span className="min-w-0">
        <span className="block text-xs text-muted-foreground">{fmtTime(a)} · {origin}</span>
        <span className="block truncate font-medium">{a.title}</span>
        {mine && <span className={cn("mt-1 inline-block rounded-full px-2 py-0.5 text-xs", mine === "going" ? "bg-success/20 text-success" : "bg-destructive/20 text-destructive")}>{ACTIVITY_INTENT_LABEL[mine]}</span>}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-sm text-muted-foreground"><span className="flex items-center gap-1" aria-label={going === 1 ? "1 persona asistirá" : `${going} personas asistirán`}><Users className="h-4 w-4" />{going}</span><ChevronRight className="h-4 w-4" /></span>
    </button>
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{a.title}</DialogTitle><DialogDescription>{fmtTime(a)} · {a.tenant_id ? `Solo ${a.tenants?.name ?? "tu gimnasio"}` : "Actividad oficial"}</DialogDescription></DialogHeader>
      {managers.length > 0 && <div className="flex flex-wrap gap-3 text-sm">{managers.map((m, k) => <span key={k} className="flex items-center gap-2"><PersonAvatar name={m.full_name} url={m.avatar_url} className="h-7 w-7" /><span className="min-w-0 break-words">{m.full_name}</span></span>)}</div>}
      {a.location && <p className="flex items-center gap-1 text-sm text-muted-foreground"><MapPin className="h-3.5 w-3.5 shrink-0" />{a.location}</p>}
      {a.description && <p className="whitespace-pre-line text-sm">{a.description}</p>}
      {a.links.length > 0 && <div className="flex flex-wrap gap-2">{a.links.map(l => <a key={l} href={l} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-1 text-sm text-primary underline"><ExternalLink className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{l.replace(/^https:\/\//, "")}</span></a>)}</div>}
      {userId && gymForAnswer && <div className="space-y-2 border-t border-border pt-3">
        <p className="text-sm font-medium">Mi respuesta</p>
        {!canAnswer && <p className="text-xs text-muted-foreground">Marca «Voy» en el evento para apuntarte a esta actividad.</p>}
        <div className="grid grid-cols-2 gap-2">{(Object.keys(ACTIVITY_INTENT_LABEL) as ActivityIntent[]).map(i => <Button key={i} size="sm" variant="outline" aria-pressed={answer?.intent === i} disabled={!canAnswer || save.isPending} className={cn(answer?.intent === i ? (i === "going" ? "bg-success text-success-foreground" : "bg-destructive/20 text-destructive") : "border-border bg-transparent text-muted-foreground")} onClick={() => save.mutate({ intent: i, partner })}>{ACTIVITY_INTENT_LABEL[i]}</Button>)}</div>
        {a.question && answer?.intent === "going" && <div className="space-y-2"><label className="block text-sm" htmlFor={`answer-${a.id}`}>{a.question}</label><Textarea id={`answer-${a.id}`} maxLength={300} value={response} disabled={!canAnswer || save.isPending} onChange={e => setResponse(e.target.value)} /><Button size="sm" variant="outline" disabled={!canAnswer || save.isPending} onClick={() => save.mutate({ intent: "going", partner })}>Guardar respuesta</Button></div>}
        {activityPartnerAllowed(a) && answer?.intent === "going" && <>
          <div className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-1 text-sm"><label htmlFor={`partner-${a.id}`}>Busco pareja para esta actividad</label><InfoHelp label="Busco pareja">Solo lo ven los socios de tu gimnasio.</InfoHelp><Switch id={`partner-${a.id}`} checked={partner} disabled={save.isPending} onCheckedChange={v => { setPartner(v); save.mutate({ intent: "going", partner: v }); }} /></div>
          {partner && <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2"><Input value={note} maxLength={200} aria-label="Nota para tus compañeros" placeholder="Nota para tus compañeros" onChange={e => setNote(e.target.value)} /><Button size="sm" variant="outline" disabled={save.isPending} onClick={() => save.mutate({ intent: "going", partner: true })}>Guardar</Button></div>}
        </>}
      </div>}
      <div className="space-y-2 border-t border-border pt-3">
        <p className="flex items-center gap-1 text-sm font-medium"><Users className="h-4 w-4 text-primary" />{going === 1 ? "1 persona asistirá" : `${going} personas asistirán`}</p>
        {seePeople && (people.length ? <><p className="text-xs text-muted-foreground">De mi gimnasio</p><div className="flex flex-wrap gap-3">{people.map((p, k) => <div key={k} className="flex items-center gap-2"><PersonAvatar name={p.full_name} url={p.avatar_url} anonymous={p.full_name === "Anónimo"} className="h-7 w-7" /><span className="text-sm">{p.full_name}{a.question && p.answer && <span className="block whitespace-pre-line break-words text-xs text-muted-foreground">{p.answer}</span>}{activityPartnerAllowed(a) && p.looking_for_partner ? ` · busca pareja${p.note ? ` («${p.note}»)` : ""}` : ""}</span></div>)}</div></> : <p className="text-sm text-muted-foreground">Nadie de tu gimnasio se ha apuntado todavía.</p>)}
        {!a.show_participants && !canEdit && <p className="text-xs text-muted-foreground">El organizador solo muestra el número de asistentes.</p>}
      </div>
      {canEdit && a.question && <AnswersExport eventId={eventId} activityId={a.id} title={a.title} question={a.question} enabled={open} />}
      {(canEdit || canAdmin) && <div className="flex items-center justify-end gap-1 border-t border-border pt-3">
        {canEdit && <ActivityEditor eventId={eventId} eventStart={eventStart} tenant={a.tenant_id} activity={a} canAdmin={canAdmin} />}
        {canAdmin && <Button size="icon" variant="ghost" aria-label="Borrar actividad" disabled={del.isPending} onClick={() => confirm("¿Borrar esta actividad?") && del.mutate()}><Trash2 className="h-4 w-4" /></Button>}
      </div>}
    </DialogContent></Dialog>
  </>;
}

function ActivityEditor({ eventId, eventStart, tenant, activity, label, canAdmin = false }: { eventId: string; eventStart: string; tenant: string | null; activity?: EventActivity; label?: string; canAdmin?: boolean }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(() => ({ question: activity?.question ?? "", title: activity?.title ?? "", description: activity?.description ?? "", location: activity?.location ?? "", links: (activity?.links ?? []).join("\n"), starts_at: local(activity?.starts_at ?? eventStart), ends_at: activity?.ends_at ? local(activity.ends_at) : "", show: activity?.show_participants ?? true, partner: activity?.allow_partner ?? false }));
  const refresh = () => qc.invalidateQueries({ queryKey: ["event-activities", eventId] });
  const { data: options = [] } = useQuery(activityManagerOptionsQuery(eventId, activity?.id ?? "", open && canAdmin && !!activity));
  const save = useMutation({
    mutationFn: () => saveActivity(eventId, tenant, activity?.id ?? null, { title: f.title.trim(), description: f.description.trim() || null, location: f.location.trim() || null, links: parseActivityLinks(f.links), starts_at: new Date(f.starts_at).toISOString(), ends_at: f.ends_at ? new Date(f.ends_at).toISOString() : null, show_participants: f.show, allow_partner: f.partner, question: f.question.trim() || null }),
    onSuccess: () => { refresh(); setOpen(false); toast.success("Actividad guardada"); }, onError: err,
  });
  const manager = useMutation({ mutationFn: (p: { user: string; on: boolean }) => { if (!activity) throw new Error("Guarda primero la actividad"); return setActivityManager(activity.id, p.user, p.on); }, onSuccess: refresh, onError: err });
  return <>
    {activity ? <Button size="icon" variant="ghost" aria-label="Editar actividad" onClick={() => setOpen(true)}><Pencil className="h-4 w-4" /></Button>
      : <Button size="sm" variant="outline" onClick={() => setOpen(true)}><Plus className="mr-1 h-4 w-4" />{label}</Button>}
    <Dialog open={open} onOpenChange={setOpen}><DialogContent className="max-h-[90vh] overflow-y-auto">
      <DialogHeader><DialogTitle>{activity ? "Editar actividad" : tenant ? "Nueva actividad de mi gimnasio" : "Nueva actividad del evento"}</DialogTitle></DialogHeader>
      {tenant && <p className="rounded-md bg-muted p-2 text-xs text-muted-foreground">Solo la ven los socios de tu gimnasio. El organizador del evento verá el título y el horario para coordinarse.</p>}
      <label className="text-sm">Título<Input value={f.title} maxLength={120} placeholder={tenant ? "Furgoneta desde el box, comida de equipo…" : "Briefing, entrega de dorsales…"} onChange={e => setF({ ...f, title: e.target.value })} /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="text-sm">Inicio<Input type="datetime-local" value={f.starts_at} onChange={e => setF({ ...f, starts_at: e.target.value })} /></label>
        <label className="text-sm">Fin (opcional)<Input type="datetime-local" value={f.ends_at} onChange={e => setF({ ...f, ends_at: e.target.value })} /></label>
      </div>
      <label className="text-sm">Lugar<Input value={f.location} maxLength={200} onChange={e => setF({ ...f, location: e.target.value })} /></label>
      <label className="text-sm">Descripción<Textarea value={f.description} maxLength={2000} onChange={e => setF({ ...f, description: e.target.value })} /></label>
      <label className="text-sm">Enlaces (uno por línea, hasta 5)<Textarea value={f.links} rows={2} placeholder="https://" onChange={e => setF({ ...f, links: e.target.value })} /></label>
      <label className="text-sm">Pregunta para los asistentes (opcional)<Input value={f.question} maxLength={200} onChange={e => setF({ ...f, question: e.target.value })} /></label>
      <label className="flex items-center justify-between gap-3 text-sm">Mostrar quién participa<Switch checked={f.show} onCheckedChange={show => setF({ ...f, show })} /></label>
      <p className="text-xs text-muted-foreground">Si lo desactivas se ve solo el número. Los nombres nunca salen del gimnasio de cada persona.</p>
      <label className="flex items-center justify-between gap-3 text-sm">Permitir «Busco pareja»<Switch checked={f.partner} onCheckedChange={partner => setF({ ...f, partner })} /></label>
      <p className="text-xs text-muted-foreground">Actívalo solo en pruebas o planes que se hacen en pareja.</p>
      {activity && canAdmin && <fieldset className="text-sm"><legend className="mb-1 font-medium">Personas encargadas</legend>
        <p className="mb-2 text-xs text-muted-foreground">Pueden cambiar el horario y la descripción de esta actividad, no borrarla.</p>
        {options.length ? <div className="max-h-40 space-y-2 overflow-y-auto">{options.map(o => <label key={o.user_id} className="flex items-center gap-2"><Checkbox checked={o.is_manager} disabled={manager.isPending} onCheckedChange={v => manager.mutate({ user: o.user_id, on: v === true })} />{o.full_name}</label>)}</div> : <p className="text-xs text-muted-foreground">No hay personas disponibles todavía.</p>}
      </fieldset>}
      <Button disabled={save.isPending || !f.title.trim() || !f.starts_at} onClick={() => save.mutate()}>Guardar actividad</Button>
    </DialogContent></Dialog>
  </>;
}
