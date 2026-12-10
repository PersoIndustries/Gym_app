import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { Bell, CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/lib/auth/session";
import { badgeLabel, noticeAge, noticeRoute, unreadNotices } from "@/lib/access/notifications";
import { inboxQuery, markNoticesRead } from "@/lib/data/notifications";

/** Header bell: every notice the person got in the last 30 days, also without phone notifications. */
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
          <DialogDescription>Tus avisos de los últimos 30 días.</DialogDescription>
        </DialogHeader>
        {unread > 0 && <Button variant="outline" size="sm" className="self-start" disabled={read.isPending} onClick={() => read.mutate(undefined)}><CheckCheck className="mr-2 h-4 w-4" />Marcar todo como leído</Button>}
        {inbox.isError ? <div className="rounded-lg border border-dashed border-border p-5 text-center text-sm"><p role="alert" className="text-destructive">No se pudieron cargar los avisos.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => inbox.refetch()}>Reintentar</Button></div>
          : inbox.isPending ? <p className="p-5 text-center text-sm text-muted-foreground">Cargando…</p>
          : list.length === 0 ? <p className="rounded-lg border border-dashed border-border p-5 text-center text-sm text-muted-foreground">No tienes avisos todavía. Aquí verás cancelaciones, plazas conseguidas y comunicados del gimnasio.</p>
          : <ul className="-mx-2 min-h-0 flex-1 divide-y divide-border overflow-y-auto">{list.map((n) => (
            <li key={n.id}>
              <button type="button" onClick={() => openNotice(n)} className="grid w-full grid-cols-[auto_minmax(0,1fr)] gap-3 px-2 py-3 text-left">
                <span aria-hidden className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read_at ? "bg-transparent" : "bg-primary"}`} />
                <span className="min-w-0">
                  <span className={`block break-words ${n.read_at ? "text-muted-foreground" : "font-semibold"}`}>{n.title}{!n.read_at && <span className="sr-only"> (sin leer)</span>}</span>
                  <span className="mt-0.5 block whitespace-pre-line break-words text-sm text-muted-foreground">{n.body}</span>
                  <span className="mt-1 block text-xs text-muted-foreground">{noticeAge(n.created_at, now)}</span>
                </span>
              </button>
            </li>))}</ul>}
      </DialogContent>
    </Dialog>
  </>;
}
