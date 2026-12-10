import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { InfoHelp } from "@/components/InfoHelp";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth/session";
import { ANNOUNCEMENT_BODY, ANNOUNCEMENT_TITLE, announcementError } from "@/lib/access/notifications";
import { announcementsQuery, sendAnnouncement } from "@/lib/data/announcements";
import { flushPush } from "@/lib/push/push.functions";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/admin/notifications")({ head: pageHead("Notificaciones", "Comunicados a todos los miembros del gimnasio."), component: Notifications });

function Notifications() {
  const { tenantId, role } = useSession();
  const qc = useQueryClient();
  const flush = useServerFn(flushPush);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const { data: list = [] } = useQuery(announcementsQuery(tenantId));
  const problem = announcementError(title, body);
  const send = useMutation({
    mutationFn: async () => { if (!tenantId) throw new Error("No hay gimnasio activo"); if (problem) throw new Error(problem); const r = await sendAnnouncement(tenantId, title, body); await flush().catch(() => undefined); return r; },
    onSuccess: (r) => { setTitle(""); setBody(""); void qc.invalidateQueries({ queryKey: ["announcements"] }); toast.success(`Comunicado publicado para ${r.audience} ${r.audience === 1 ? "persona" : "personas"} · ${r.reachable} con avisos activados`); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo enviar"),
  });
  if (!tenantId) return <AppShell title="Notificaciones"><p className="text-sm text-muted-foreground">No tienes gimnasio activo.</p></AppShell>;
  if (role !== "admin") return <AppShell title="Notificaciones"><p className="text-sm text-muted-foreground">Solo la administración del gimnasio puede enviar comunicados.</p></AppShell>;
  return (
    <AppShell title="Notificaciones">
      <section className="rounded-xl border border-border bg-card p-4">
        <div className="flex items-center gap-2"><Megaphone className="h-4 w-4 text-primary" /><h2 className="font-semibold">Nuevo comunicado</h2><InfoHelp label="Comunicados">Llega a todos los miembros activos del gimnasio. Quien tiene los avisos activados lo recibe en el móvil; todos lo ven además en la campanita y en su inicio durante 7 días. No se puede editar ni borrar después de enviarlo.</InfoHelp></div>
        <div className="mt-3 space-y-3">
          <div><Label htmlFor="notice-title">Título</Label><Input id="notice-title" value={title} maxLength={ANNOUNCEMENT_TITLE.max} placeholder="Cambio de horario el viernes" onChange={(e) => setTitle(e.target.value)} /></div>
          <div><Label htmlFor="notice-body">Mensaje</Label><Textarea id="notice-body" rows={4} value={body} maxLength={ANNOUNCEMENT_BODY.max} placeholder="El viernes cerramos a las 14:00 por mantenimiento." onChange={(e) => setBody(e.target.value)} /><p className="mt-1 text-right text-xs text-muted-foreground">{body.trim().length}/{ANNOUNCEMENT_BODY.max}</p></div>
          <Button disabled={send.isPending || !!problem} onClick={() => confirm("¿Enviar este comunicado a todos los miembros del gimnasio?") && send.mutate()}><Send className="mr-2 h-4 w-4" />{send.isPending ? "Enviando…" : "Enviar a todos"}</Button>
        </div>
      </section>
      <h2 className="mt-6 mb-3 font-semibold">Enviados</h2>
      {list.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">Todavía no has enviado ningún comunicado.</p> : <div className="space-y-2">{list.map((a) => (
        <article key={a.id} className="rounded-lg border border-border bg-card p-3">
          <p className="font-medium break-words">{a.title}</p>
          <p className="mt-1 whitespace-pre-line break-words text-sm text-muted-foreground">{a.body}</p>
          <p className="mt-2 text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}{a.author_name ? ` · ${a.author_name}` : ""} · {a.audience} {a.audience === 1 ? "persona" : "personas"}, {a.reachable} con avisos activados</p>
        </article>))}</div>}
    </AppShell>
  );
}
