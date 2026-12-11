import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Eye, EyeOff, Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { InfoHelp } from "@/components/InfoHelp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth/session";
import { ANNOUNCEMENT_BODY, ANNOUNCEMENT_TITLE, announcementError } from "@/lib/access/notifications";
import { announcementState, defaultUntil, lastVisibleDay, madridDay, addDays, MAX_VISIBLE_DAYS, untilError, type AnnouncementState } from "@/lib/access/announcements";
import { announcementsQuery, sendAnnouncement, setAnnouncementVisibility } from "@/lib/data/announcements";
import { flushPush } from "@/lib/push/push.functions";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/notifications")({ head: pageHead("Notificaciones", "Comunicados a todos los miembros del gimnasio."), component: Notifications });

const STATE: Record<AnnouncementState, { label: string; cls: string }> = {
  visible: { label: "Visible en el inicio", cls: "bg-primary/15 text-primary" },
  hidden: { label: "Oculto", cls: "bg-muted text-muted-foreground" },
  expired: { label: "Caducado", cls: "bg-muted text-muted-foreground" },
};
const dayLabel = (day: string) => new Date(`${day}T12:00:00Z`).toLocaleDateString("es-ES", { day: "numeric", month: "short", timeZone: "UTC" });
type Sent = { id: string; title: string; body: string; author_name: string | null; audience: number; reachable: number; created_at: string; visible_until: string; hidden_at: string | null };

function SentNotice({ a }: { a: Sent }) {
  const qc = useQueryClient();
  const now = new Date();
  const state = announcementState(a, now);
  const [until, setUntil] = useState(lastVisibleDay(a.visible_until));
  const problem = untilError(until, now);
  const changed = until !== lastVisibleDay(a.visible_until);
  const save = useMutation({
    mutationFn: (hidden: boolean) => setAnnouncementVisibility(a.id, hidden, changed ? until : undefined),
    onSuccess: (_r, hidden) => { void qc.invalidateQueries({ queryKey: ["announcements"] }); toast.success(hidden ? "Comunicado oculto del inicio" : "Comunicado visible en el inicio"); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  return (
    <article className="rounded-lg border border-border bg-card p-3">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <p className="min-w-0 font-medium break-words">{a.title}</p>
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATE[state].cls}`}>{STATE[state].label}</span>
      </div>
      <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{a.body}</p>
      <p className="mt-2 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{a.author_name ? ` · ${a.author_name}` : ""} · {a.audience} {a.audience === 1 ? "persona" : "personas"}, {a.reachable} con avisos activados</p>
      <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
        <div className="min-w-0"><Label htmlFor={`until-${a.id}`} className="text-xs">Visible hasta</Label><Input id={`until-${a.id}`} type="date" className="w-40" value={until} min={madridDay(now)} max={addDays(madridDay(now), MAX_VISIBLE_DAYS)} onChange={(e) => setUntil(e.target.value)} /></div>
        {state === "visible"
          ? <>{changed && <Button size="sm" disabled={save.isPending || !!problem} onClick={() => save.mutate(false)}>Guardar fecha</Button>}<Button size="sm" variant="secondary" disabled={save.isPending} onClick={() => save.mutate(true)}><EyeOff className="mr-2 h-4 w-4" />Ocultar del inicio</Button></>
          : <Button size="sm" disabled={save.isPending || !!problem || (state === "expired" && !changed)} onClick={() => save.mutate(false)}><Eye className="mr-2 h-4 w-4" />Mostrar en el inicio</Button>}
      </div>
      {problem ? <p className="mt-2 text-xs text-destructive">{problem}</p> : state === "expired" && !changed ? <p className="mt-2 text-xs text-muted-foreground">Caducó el {dayLabel(lastVisibleDay(a.visible_until))}. Elige una fecha nueva para volver a mostrarlo.</p> : null}
    </article>
  );
}

function Notifications() {
  const { tenantId, can } = useSession();
  const qc = useQueryClient();
  const flush = useServerFn(flushPush);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [until, setUntil] = useState(() => defaultUntil(new Date()));
  const { data: list = [] } = useQuery(announcementsQuery(tenantId));
  const today = madridDay(new Date());
  const problem = announcementError(title, body) ?? untilError(until, new Date());
  const send = useMutation({
    mutationFn: async () => { if (!tenantId) throw new Error("No hay gimnasio activo"); if (problem) throw new Error(problem); const r = await sendAnnouncement(tenantId, title, body, until); await flush().catch(() => undefined); return r; },
    onSuccess: (r) => { setTitle(""); setBody(""); setUntil(defaultUntil(new Date())); void qc.invalidateQueries({ queryKey: ["announcements"] }); toast.success(`Comunicado publicado para ${r.audience} ${r.audience === 1 ? "persona" : "personas"} · ${r.reachable} con avisos activados`); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo enviar"),
  });
  if (!tenantId) return <AppShell title="Notificaciones"><p className="text-sm text-muted-foreground">No tienes gimnasio activo.</p></AppShell>;
  if (!can("announcements.send")) return <AppShell title="Notificaciones"><p className="text-sm text-muted-foreground">No tienes permiso para enviar comunicados.</p></AppShell>;
  return (
    <AppShell title="Notificaciones">
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /><h2 className="font-semibold">Nuevo comunicado</h2><InfoHelp label="Comunicados">Llega a todos los miembros activos del gimnasio. Quien tiene los avisos activados lo recibe en el móvil; todos lo ven además en la campanita y, hasta el día que elijas, en su inicio (también profesores y administración). Después de enviarlo no se puede cambiar el texto, pero sí ocultarlo del inicio o cambiar hasta cuándo se muestra.</InfoHelp></div>
        <div className="mt-3 space-y-3">
          <div><Label htmlFor="notice-title">Título</Label><Input id="notice-title" value={title} maxLength={ANNOUNCEMENT_TITLE.max} placeholder="Cambio de horario el viernes" onChange={(e) => setTitle(e.target.value)} /></div>
          <div><Label htmlFor="notice-body">Mensaje</Label><Textarea id="notice-body" rows={4} value={body} maxLength={ANNOUNCEMENT_BODY.max} placeholder="El viernes cerramos a las 14:00 por mantenimiento." onChange={(e) => setBody(e.target.value)} /><p className="mt-1 text-right text-xs text-muted-foreground">{body.trim().length}/{ANNOUNCEMENT_BODY.max}</p></div>
          <div><Label htmlFor="notice-until">Visible en el inicio hasta</Label><Input id="notice-until" type="date" className="w-44" value={until} min={today} max={addDays(today, MAX_VISIBLE_DAYS)} onChange={(e) => setUntil(e.target.value)} /><p className="mt-1 text-xs text-muted-foreground">Ese día incluido. Por defecto 7 días; máximo {MAX_VISIBLE_DAYS}.</p></div>
          <Button disabled={send.isPending || !!problem} onClick={() => confirm("¿Enviar este comunicado a todos los miembros del gimnasio?") && send.mutate()}><Send className="mr-2 h-4 w-4" />{send.isPending ? "Enviando…" : "Enviar a todos"}</Button>
        </div>
      </section>
      <h2 className="mt-6 mb-3 font-semibold">Enviados</h2>
      {list.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Todavía no has enviado ningún comunicado.</p> : <div className="space-y-2">{list.map((a) => <SentNotice key={a.id} a={a} />)}</div>}
    </AppShell>
  );
}
