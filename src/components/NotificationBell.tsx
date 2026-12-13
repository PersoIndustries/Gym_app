import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { AlertTriangle, Bell, CalendarClock, CheckCheck, CircleCheck, Megaphone, Shield, TriangleAlert, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/lib/auth/session";
import { badgeLabel, INBOX_DAYS, isPlatformNotice, isStaffNotice, noticeAge, noticeRoute, noticeTone, unreadNotices, type NoticeTone } from "@/lib/access/notifications";
import { inboxQuery, markNoticesRead } from "@/lib/data/notifications";

const TONE: Record<NoticeTone, { icon: LucideIcon; box: string; label: string }> = {
  danger: { icon: AlertTriangle, box: "bg-destructive/15 text-destructive", label: "Importante" },
  warning: { icon: TriangleAlert, box: "bg-warning/15 text-warning", label: "Atención" },
  success: { icon: CircleCheck, box: "bg-success/15 text-success", label: "Buena noticia" },
  announce: { icon: Megaphone, box: "bg-primary/15 text-primary", label: "Gimnasio" },
  info: { icon: CalendarClock, box: "bg-muted text-muted-foreground", label: "Recordatorio" },
};

/** Header bell: the person's notices of the last week, also without phone notifications. */
export function NotificationBell() {
  const { user, tenantId, memberships, setTenantId } = useSession();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const inbox = useQuery(inboxQuery(user?.id));
  const list = inbox.data ?? [];
  const unread = unreadNotices(list);
  const badge = badgeLabel(unread);
  const read = useMutation({
    mutationFn: (ids?: string[]) => markNoticesRead(ids),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["notice-inbox"] }),
    onError: () => toast.error("No se pudo marcar como leído"),
  });
  if (!user) return null;
  const openNotice = (n: (typeof list)[number]) => {
    if (!n.read_at) read.mutate([n.id]);
    // A notice from another of the person's gyms opens in that gym, never with the wrong one active.
    if (n.tenant_id && n.tenant_id !== tenantId && memberships.some((m) => m.tenant_id === n.tenant_id)) setTenantId(n.tenant_id);
    setOpen(false);
    void navigate(noticeRoute(n.url));
  };
  const now = new Date();
  return <>
    <button type="button" onClick={() => setOpen(true)} aria-label={unread ? `Avisos, ${unread} sin leer` : "Avisos"} className="relative rounded-md p-2 text-muted-foreground">
      <Bell className="h-5 w-5" />
      {badge && <span aria-hidden className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">{badge}</span>}
    </button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="flex max-h-[85dvh] flex-col gap-3">
        <DialogHeader>
          <DialogTitle>Avisos</DialogTitle>
          <DialogDescription>Tus avisos de los últimos {INBOX_DAYS} días.</DialogDescription>
        </DialogHeader>
        {unread > 0 && <Button variant="outline" size="sm" className="self-start" disabled={read.isPending} onClick={() => read.mutate(undefined)}><CheckCheck className="mr-2 h-4 w-4" />Marcar todo como leído</Button>}
        {inbox.isError ? <div className="rounded-lg border border-dashed border-border p-5 text-center text-sm"><p role="alert" className="text-destructive">No se pudieron cargar los avisos.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => inbox.refetch()}>Reintentar</Button></div>
          : inbox.isPending ? <p className="p-5 text-center text-sm text-muted-foreground">Cargando…</p>
          : list.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No tienes avisos esta semana. Aquí verás cancelaciones, plazas conseguidas y comunicados del gimnasio.</p>
          : <ul className="-mx-2 min-h-0 flex-1 space-y-0.5 overflow-y-auto">{list.map((n) => {
            const tone = TONE[noticeTone(n.kind)]; const Icon = tone.icon; const staff = isStaffNotice(n.kind); const platform = isPlatformNotice(n.kind);
            const titleClass = platform ? "font-bold text-destructive" : staff ? `font-bold text-warning ${n.read_at ? "opacity-80" : ""}` : n.read_at ? "font-medium text-muted-foreground" : "font-bold";
            return <li key={n.id}>
              <button type="button" onClick={() => openNotice(n)} className={`grid w-full grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-2.5 rounded-lg px-2 py-2 text-left ${n.read_at ? "" : "bg-primary/5"}`}>
                <span aria-hidden className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${tone.box} ${n.read_at ? "opacity-60" : ""}`}><Icon className="h-3.5 w-3.5" /></span>
                <span className="min-w-0">
                  <span className="flex items-start gap-2">
                    <span className={`min-w-0 flex-1 break-words leading-snug ${titleClass}`}>
                      <span className="sr-only">{tone.label}: {platform ? "Plataforma: " : staff ? "Gestión: " : ""}</span>
                      {staff && <Shield className={`mr-1 inline h-3.5 w-3.5 -translate-y-px ${platform ? "text-destructive" : "text-warning"}`} aria-hidden title={platform ? "Plataforma" : "Gestión"} />}
                      {n.title}{!n.read_at && <span className="sr-only"> (sin leer)</span>}
                    </span>
                    <span className="shrink-0 pt-0.5 text-xs text-muted-foreground first-letter:uppercase">{noticeAge(n.created_at, now)}</span>
                  </span>
                  <span className={`mt-1 line-clamp-2 whitespace-pre-line break-words text-sm leading-snug ${n.read_at ? "text-muted-foreground" : "text-foreground/80"}`}>{n.body}</span>
                </span>
                <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-primary"}`} />
              </button>
            </li>; })}</ul>}
      </DialogContent>
    </Dialog>
  </>;
}
