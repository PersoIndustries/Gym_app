import { createFileRoute, Link, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarDays, Dumbbell, Layers, MessageSquareHeart, Newspaper, Users } from "lucide-react";
import { toast } from "sonner";
import { CreateTenantButton } from "@/components/platform/RealTenants";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { computeMrr, deletePlatformTenant, fmtEUR, platformMembersQuery, platformTenantsQuery, type PlatformTenant, type TenantStatus } from "@/lib/data/platform";
import { eventInboxQuery } from "@/lib/data/events";
import { appFeedbackQuery } from "@/lib/data/feedback";
import { platformChangelogQuery } from "@/lib/data/platform-catalog";
import { useSession } from "@/lib/auth/session";
import { APP_VERSION } from "@/lib/app-version";
import type { TenantRole } from "@/lib/domain/types";
import { pageHead } from "@/lib/seo";

const STATUS: Record<TenantStatus, string> = { active: "Activo", trial: "En prueba", paused: "Suspendido", cancelled: "Baja" };
const ROLE: Record<TenantRole, string> = { athlete: "Atleta", coach: "Coach", admin: "Admin box" };

export const Route = createFileRoute("/_authenticated/platform")({ head: pageHead("Inicio consola", "Consola de plataforma: operación y gimnasios."), component: Platform });

function Platform() {
  const { platformRole, loading } = useSession();
  const isAdmin = platformRole === "super_admin";
  const { data: tenants = [], isLoading, error } = useQuery(platformTenantsQuery());
  const { data: inbox } = useQuery(eventInboxQuery(isAdmin));
  const { data: feedback = [] } = useQuery(appFeedbackQuery(isAdmin));
  const { data: changelog = [] } = useQuery(platformChangelogQuery(true));
  const [q, setQ] = useState("");
  const [st, setSt] = useState<"all" | TenantStatus>("all");
  const [openId, setOpenId] = useState<string | null>(null);
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;

  const rows = tenants.filter(
    (t) => (st === "all" || t.status === st) && `${t.name} ${t.city ?? ""} ${t.owner_name ?? ""} ${t.invite_code ?? ""}`.toLowerCase().includes(q.toLowerCase()),
  );
  const open = tenants.find((t) => t.id === openId) ?? null;
  const mrr = computeMrr(tenants);
  const pendingEvents = inbox ? inbox.review + inbox.proposals + inbox.claims : 0;
  const newFeedback = feedback.filter((f) => f.status === "new").length;
  const latest = changelog.find((c) => c.published) ?? changelog[0];

  const shortcuts = [
    ...(isAdmin ? [
      { to: "/platform/users" as const, label: "Usuarios", hint: "Cuentas y boxes", icon: Users },
      { to: "/platform/events" as const, label: "Eventos", hint: pendingEvents ? `${pendingEvents} pendientes` : "Moderación", icon: CalendarDays },
      { to: "/platform/feedback" as const, label: "Feedback", hint: newFeedback ? `${newFeedback} nuevos` : "Ideas y fallos", icon: MessageSquareHeart },
    ] : []),
    { to: "/platform/activities" as const, label: "Actividades", hint: "Catálogo por defecto", icon: Layers },
    { to: "/platform/exercises" as const, label: "Ejercicios", hint: "Catálogo Meowscle", icon: Dumbbell },
    { to: "/platform/changelog" as const, label: "Novedades", hint: latest ? `v${latest.version}` : `App v${APP_VERSION}`, icon: Newspaper },
  ];

  return (
    <ConsoleShell
      title="Inicio"
      subtitle="Operación de plataforma y gimnasios"
      action={
        <>
          <CreateTenantButton />
          <Select value={st} onValueChange={(v) => setSt(v as typeof st)}>
            <SelectTrigger className="w-full sm:w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {Object.entries(STATUS).map(([k, l]) => (
                <SelectItem key={k} value={k}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input placeholder="Buscar gimnasio, ciudad, titular…" value={q} onChange={(e) => setQ(e.target.value)} className="w-full sm:w-72" />
        </>
      }
    >
      <div className="mb-6 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {shortcuts.map(({ to, label, hint, icon: Icon }) => (
          <Link key={to} to={to} className="rounded-xl border border-border bg-card p-3 transition-colors hover:bg-accent/40">
            <Icon className="mb-2 h-4 w-4 text-muted-foreground" />
            <p className="text-sm font-medium">{label}</p>
            <p className="truncate text-xs text-muted-foreground">{hint}</p>
          </Link>
        ))}
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {[
          ["Gimnasios", tenants.length],
          ["Activos", tenants.filter((t) => t.status === "active").length],
          ["En prueba", tenants.filter((t) => t.status === "trial").length],
          ["MRR", fmtEUR(mrr)],
        ].map(([l, v]) => (
          <div key={l as string} className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5">
            <p className="text-sm text-muted-foreground">{l}</p>
            <p className="mt-1 truncate font-display text-xl font-bold sm:text-2xl">{v}</p>
          </div>
        ))}
      </div>

      {error && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudieron cargar los gimnasios"}</p>}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando gimnasios…</p>
      ) : (
        <>
        <ul className="space-y-2 md:hidden">
          {rows.map((t) => (
            <li key={t.id}>
              <button onClick={() => setOpenId(t.id)} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-border bg-card p-4 text-left">
                <span className="min-w-0">
                  <span className="block truncate font-medium">{t.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{t.city ?? "Sin ciudad"} · {t.owner_name ?? "Sin titular"}</span>
                  <span className="mt-1 block truncate text-xs text-muted-foreground">{t.plan_label} · {t.members} socios</span>
                </span>
                <Badge variant={t.status === "active" ? "default" : t.status === "trial" ? "secondary" : "outline"}>{STATUS[t.status]}</Badge>
              </button>
            </li>
          ))}
          {rows.length === 0 && <li className="text-sm text-muted-foreground">No hay gimnasios que coincidan.</li>}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border border-border bg-card md:block">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Gimnasio</TableHead>
                <TableHead>Ciudad</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead className="text-right">Socios</TableHead>
                <TableHead>Prueba hasta</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((t) => (
                <TableRow key={t.id} className="cursor-pointer" onClick={() => setOpenId(t.id)}>
                  <TableCell>
                    <p className="font-medium">{t.name}</p>
                    <p className="text-xs text-muted-foreground">{t.owner_name ?? "Sin titular"}{t.invite_code ? ` · ${t.invite_code}` : ""}</p>
                  </TableCell>
                  <TableCell>{t.city ?? "—"}</TableCell>
                  <TableCell>
                    {t.plan_label}
                    {t.billing === "year" ? " · anual" : ""}
                    {t.discount_pct > 0 ? ` · −${t.discount_pct}%` : ""}
                  </TableCell>
                  <TableCell className="text-right">{t.members}</TableCell>
                  <TableCell className="text-sm">{t.trial_ends_on ?? "—"}</TableCell>
                  <TableCell>
                    <Badge variant={t.status === "active" ? "default" : t.status === "trial" ? "secondary" : "outline"}>{STATUS[t.status]}</Badge>
                  </TableCell>
                  <TableCell>
                    <Button size="sm" variant="outline">
                      Ver
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
              {rows.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-sm text-muted-foreground">
                    No hay gimnasios que coincidan.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </div>
        </>
      )}

      {open && <TenantSheet t={open} onClose={() => setOpenId(null)} />}
    </ConsoleShell>
  );
}

function TenantSheet({ t, onClose }: { t: PlatformTenant; onClose: () => void }) {
  const { platformRole } = useSession();
  const qc = useQueryClient();
  const { data: members = [], isLoading } = useQuery(platformMembersQuery(t.id));
  const [uq, setUq] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [typed, setTyped] = useState("");
  const ulist = members.filter((u) => u.name.toLowerCase().includes(uq.toLowerCase()));
  const canDelete = !!platformRole;
  const nameOk = typed.trim() === t.name;
  const remove = useMutation({
    mutationFn: () => deletePlatformTenant(t.id),
    onSuccess: () => {
      toast.success(`«${t.name}» eliminado`);
      setConfirm(false);
      setTyped("");
      onClose();
      void qc.invalidateQueries({ queryKey: ["platform-tenants"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar"),
  });
  return (
    <>
      <Sheet open onOpenChange={(o) => !o && onClose()}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-3xl">
          <SheetHeader>
            <SheetTitle className="text-2xl">{t.name}</SheetTitle>
            <p className="text-sm text-muted-foreground">
              {t.city ?? "—"} · {t.owner_name ?? "Sin titular"} · desde {t.created_at}
            </p>
          </SheetHeader>
          <Tabs defaultValue="ops" className="mt-6">
            <TabsList>
              <TabsTrigger value="ops">Suscripción</TabsTrigger>
              <TabsTrigger value="users">Miembros ({members.length})</TabsTrigger>
            </TabsList>

            <TabsContent value="ops" className="space-y-4 pt-4">
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2 sm:gap-4">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Estado del box</p>
                  <p className="font-medium">{STATUS[t.status]}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Plan SaaS</p>
                  <p className="font-medium">
                    {t.plan_label}
                    {t.billing ? ` · ${t.billing === "year" ? "anual" : "mensual"}` : ""}
                  </p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Cuota efectiva</p>
                  <p className="font-medium">{fmtEUR(t.monthly_cents)}/mes</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Fin de prueba</p>
                  <p className="font-medium">{t.trial_ends_on ?? "—"}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Código de acceso</p>
                  <p className="font-mono font-medium">{t.invite_code ?? "—"}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Descuento</p>
                  <p className="font-medium">{t.discount_pct > 0 ? `${t.discount_pct}%` : "Ninguno"}</p>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                La edición de plan, estado y códigos se hace en el box o vía Lovable/SQL: la suscripción solo admite lectura desde la consola.
              </p>
              {canDelete && (
                <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-4">
                  <p className="text-sm font-medium text-destructive">Zona peligrosa</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Elimina el gimnasio y todos sus datos (socios del box, clases, cuotas, códigos…). Las cuentas de las personas no se borran. No se puede deshacer.
                  </p>
                  <Button
                    className="mt-3"
                    size="sm"
                    variant="destructive"
                    onClick={() => { setTyped(""); setConfirm(true); }}
                  >
                    Eliminar gimnasio
                  </Button>
                </div>
              )}
            </TabsContent>

            <TabsContent value="users" className="space-y-3 pt-4">
              <Input placeholder="Buscar miembro…" value={uq} onChange={(e) => setUq(e.target.value)} />
              {isLoading ? (
                <p className="text-sm text-muted-foreground">Cargando…</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Miembro</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {ulist.map((u) => (
                      <TableRow key={u.id} className={u.status === "suspended" ? "opacity-60" : ""}>
                        <TableCell className="font-medium">{u.name}</TableCell>
                        <TableCell>{ROLE[u.role]}</TableCell>
                        <TableCell>
                          <Badge variant={u.status === "suspended" ? "destructive" : "secondary"}>{u.status === "suspended" ? "Suspendido" : "Activo"}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              {!isLoading && ulist.length === 0 && <p className="text-sm text-muted-foreground">No hay miembros.</p>}
            </TabsContent>
          </Tabs>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirm} onOpenChange={(o) => { if (!o) { setConfirm(false); setTyped(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="break-words">¿Eliminar «{t.name}»?</AlertDialogTitle>
            <AlertDialogDescription className="space-y-3 break-words">
              <span className="block">
                Se borrarán socios del box, clases, cuotas, códigos y la suscripción. Las cuentas de usuario se mantienen. Esta acción no se puede deshacer.
              </span>
              <label className="block text-sm text-foreground">
                Escribe <span className="font-semibold">{t.name}</span> para confirmar
                <Input className="mt-2" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" aria-label="Nombre del gimnasio" />
              </label>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={remove.isPending}>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={!nameOk || remove.isPending}
              onClick={(e) => { e.preventDefault(); if (nameOk) remove.mutate(); }}
            >
              {remove.isPending ? "Eliminando…" : "Eliminar definitivamente"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
