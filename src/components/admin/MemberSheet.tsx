import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Ban, CheckCircle2, ChevronLeft, ChevronRight, HeartPulse, Plus, Trash2 } from "lucide-react";
import { PersonAvatar } from "@/components/PersonAvatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { InfoHelp } from "@/components/InfoHelp";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { classUsageQuery, healthNoteQuery } from "@/lib/data/gym";
import { exercisesQuery, memberRmsQuery } from "@/lib/data/box";
import { attendanceOutcome, madridMonth, monthUsed, monthWindow, OUTCOME_LABEL, type Outcome } from "@/lib/access/usage";
import type { TenantRole } from "@/lib/domain/types";
import { formatMark, type ExerciseUnit } from "@/lib/training/units";
import { cn } from "@/lib/utils";

const ROLE: Record<TenantRole, string> = { athlete: "Alumno", coach: "Profesor", admin: "Admin" };
const TONE: Record<Outcome, string> = { attended: "border-success/40 text-success", missed: "border-destructive/40 text-destructive", upcoming: "border-primary/40 text-primary", unmarked: "text-muted-foreground", waitlist: "text-muted-foreground", declined: "text-muted-foreground", cancelled: "text-muted-foreground" };

export type MemberSheetPlan = { msId: string; planId: string; name: string; monthly: number | null; classes: boolean };
export type MemberSheetData = {
  user_id: string;
  member_id: string;
  name: string;
  avatar_url: string | null;
  preferred_level_name: string | null;
  role: TenantRole;
  status: "active" | "suspended";
  status_note: string | null;
  custom_role_id: string | null;
  plans: MemberSheetPlan[];
};

export type MemberSheetAdmin = {
  manageQuotas: boolean;
  manageRoles: boolean;
  manageAccess: boolean;
  editable: boolean;
  catalog: { id: string; name: string }[];
  customRoles: { id: string; name: string }[];
  pending?: boolean;
  onAddQuota: (planId: string) => void;
  onEndQuota: (msId: string) => void;
  onSetRole: (role: TenantRole) => void;
  onAssignCustomRole: (roleId: string | null) => void;
  onSetStatus: (status: "active" | "suspended", note: string | null) => void;
  onRemove: () => void;
};

export type MemberSheetVisibility = {
  health?: boolean;
  metrics?: boolean;
};

type Confirm =
  | null
  | { kind: "role"; role: TenantRole }
  | { kind: "customRole"; roleId: string | null; label: string }
  | { kind: "endQuota"; msId: string; planName: string }
  | { kind: "reactivate" }
  | { kind: "remove" };

type Tab = "datos" | "nivel" | "metricas" | "salud" | "admin";

/** Ficha de un socio por pestañas: datos, nivel, métricas, salud y administración al final. */
export function MemberSheet({ tenantId, member, admin, visibility, onClose }: {
  tenantId: string;
  member: MemberSheetData | null;
  admin?: MemberSheetAdmin | null;
  visibility?: MemberSheetVisibility;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<Tab>("datos");
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [suspendNote, setSuspendNote] = useState("");
  const [confirmSuspend, setConfirmSuspend] = useState(false);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const showHealth = visibility?.health !== false;
  const showMetrics = visibility?.metrics !== false;
  const showAdmin = !!admin && (admin.manageQuotas || admin.manageRoles || admin.manageAccess);
  const w = monthWindow(month, month);
  const { data: rows = [], isLoading, isError } = useQuery(classUsageQuery(tenantId, member?.user_id, w.from, w.to, !!member && showMetrics && (tab === "metricas" || tab === "datos")));
  const note = useQuery({ ...healthNoteQuery(member?.user_id), enabled: !!member && showHealth && (tab === "salud" || tab === "datos") });
  const { data: exercises = [] } = useQuery({ ...exercisesQuery(tenantId), enabled: !!member && tab === "nivel" && showMetrics });
  const { data: rms = {}, isLoading: rmsLoading, isError: rmsError } = useQuery(memberRmsQuery(member?.user_id, !!member && tab === "nivel" && showMetrics));
  const key = madridMonth(month);
  const list = rows.filter((r) => madridMonth(r.starts_at) === key);
  const used = monthUsed(rows, key);
  const count = (o: Outcome) => list.filter((r) => attendanceOutcome(r) === o).length;
  const withClasses = (member?.plans ?? []).filter((p) => p.classes);
  const limit = withClasses.length === 0 || withClasses.some((p) => p.monthly === null) ? null : withClasses.reduce((s, p) => s + (p.monthly ?? 0), 0);
  const fmt = (iso: string) => new Date(iso).toLocaleString("es-ES", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const customName = admin?.customRoles.find((c) => c.id === member?.custom_role_id)?.name;
  const subtitle = [
    member ? ROLE[member.role] : null,
    member?.plans.length ? member.plans.map((p) => p.name).join(" · ") : "Sin cuota activa",
    member?.status === "suspended" ? "Suspendido" : null,
  ].filter(Boolean).join(" · ");
  const availablePlans = admin?.catalog.filter((p) => !member?.plans.some((a) => a.planId === p.id)) ?? [];
  const marks = exercises.map((e) => ({ e, value: rms[e.id] })).filter((x) => x.value != null);

  const resetUi = () => {
    setTab("datos");
    setConfirmSuspend(false);
    setSuspendNote("");
    setConfirm(null);
  };

  const runConfirm = () => {
    if (!admin || !confirm) return;
    if (confirm.kind === "role") admin.onSetRole(confirm.role);
    if (confirm.kind === "customRole") admin.onAssignCustomRole(confirm.roleId);
    if (confirm.kind === "endQuota") admin.onEndQuota(confirm.msId);
    if (confirm.kind === "reactivate") admin.onSetStatus("active", null);
    if (confirm.kind === "remove") admin.onRemove();
    setConfirm(null);
  };

  const confirmCopy = (): { title: string; body: string; action: string; destructive?: boolean } => {
    if (!member || !confirm) return { title: "", body: "", action: "Confirmar" };
    if (confirm.kind === "role") return { title: `¿Cambiar rol a ${ROLE[confirm.role]}?`, body: `${member.name} pasará a ser ${ROLE[confirm.role]}. Puede afectar a lo que puede gestionar en el gimnasio.`, action: "Cambiar rol" };
    if (confirm.kind === "customRole") return { title: "¿Cambiar nivel de profesor?", body: `Se aplicará «${confirm.label}» a ${member.name}.`, action: "Cambiar" };
    if (confirm.kind === "endQuota") return { title: `¿Quitar la cuota ${confirm.planName}?`, body: `${member.name} dejará de tener esa cuota activa.`, action: "Quitar cuota", destructive: true };
    if (confirm.kind === "reactivate") return { title: `¿Reactivar a ${member.name}?`, body: "Volverá a poder reservar y usar el gimnasio según su cuota.", action: "Reactivar" };
    return { title: `¿Dar de baja a ${member.name}?`, body: "Perderá el acceso al box y sus cuotas dejarán de aplicarse. Esta acción no se puede deshacer desde aquí.", action: "Dar de baja", destructive: true };
  };
  const copy = confirmCopy();

  return <>
    <Dialog open={!!member} onOpenChange={(o) => { if (!o) { onClose(); resetUi(); } }}>
      <DialogContent className="flex h-[min(85dvh,36rem)] flex-col gap-0 overflow-hidden p-0 sm:max-w-lg">
        {member && (
          <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="flex min-h-0 flex-1 flex-col">
            <div className="shrink-0 space-y-4 border-b border-border px-6 pb-3 pt-6 pr-12">
              <DialogHeader>
                <div className="flex items-start gap-3">
                  <PersonAvatar name={member.name} url={member.avatar_url} className="mt-0.5 h-12 w-12 shrink-0 text-sm" />
                  <div className="min-w-0">
                    <DialogTitle className="break-words">{member.name}</DialogTitle>
                    <DialogDescription className="break-words">{subtitle}</DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <TabsList className="flex h-auto w-full flex-wrap justify-start gap-1">
                <TabsTrigger value="datos">Datos</TabsTrigger>
                <TabsTrigger value="nivel">Nivel</TabsTrigger>
                {showMetrics && <TabsTrigger value="metricas">Métricas</TabsTrigger>}
                {showHealth && <TabsTrigger value="salud">Salud</TabsTrigger>}
                {showAdmin && <TabsTrigger value="admin">Administración</TabsTrigger>}
              </TabsList>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
              <TabsContent value="datos" className="mt-0 space-y-3">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Rol</p>
                  <p className="font-medium">{ROLE[member.role]}{member.role === "coach" && customName ? ` · ${customName}` : ""}</p>
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Cuotas</p>
                  {member.plans.length
                    ? <div className="mt-1 flex flex-wrap gap-1.5">{member.plans.map((p) => <Badge key={p.msId} variant="outline">{p.name}</Badge>)}</div>
                    : <p className="mt-1 text-sm text-muted-foreground">Sin cuota activa</p>}
                </div>
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Estado</p>
                  <p className={cn("font-medium", member.status === "suspended" && "text-destructive")}>{member.status === "suspended" ? "Suspendido" : "Activo"}</p>
                  {member.status === "suspended" && member.status_note && <p className="mt-1 text-xs text-muted-foreground">Motivo: {member.status_note}</p>}
                </div>
                {(showHealth || showMetrics) && (
                  <div className="grid grid-cols-2 gap-2">
                    {showHealth && (
                      <button type="button" onClick={() => setTab("salud")} className="rounded-lg border border-border p-3 text-left hover:border-primary">
                        <p className="flex items-center gap-1 text-xs text-muted-foreground"><HeartPulse className="h-3.5 w-3.5 text-warning" />Salud</p>
                        <p className="mt-1 line-clamp-2 text-sm">{note.isLoading ? "…" : note.data ? note.data : "Sin notas"}</p>
                      </button>
                    )}
                    {showMetrics && (
                      <button type="button" onClick={() => setTab("metricas")} className="rounded-lg border border-border p-3 text-left hover:border-primary">
                        <p className="text-xs text-muted-foreground">Este mes</p>
                        <p className="mt-1 font-display text-xl font-bold">{used}{limit !== null ? <span className="text-sm font-normal text-muted-foreground"> / {limit}</span> : null}</p>
                        <p className="text-xs text-muted-foreground">clases contadas</p>
                      </button>
                    )}
                  </div>
                )}
              </TabsContent>

              <TabsContent value="nivel" className="mt-0 space-y-3">
                <div className="rounded-lg border border-border p-3">
                  <p className="text-xs text-muted-foreground">Nivel en WOD</p>
                  <p className="font-medium">{member.preferred_level_name ?? "Sin preferencia"}</p>
                </div>
                {showMetrics ? (
                  <div>
                    <h3 className="mb-2 text-sm font-semibold">Marcas (RMs)</h3>
                    {rmsError && <p role="alert" className="text-sm text-destructive">No se pudieron cargar las marcas.</p>}
                    {rmsLoading && <p className="text-sm text-muted-foreground">Cargando marcas…</p>}
                    {!rmsLoading && !rmsError && !marks.length && <p className="text-sm text-muted-foreground">Aún no ha guardado marcas.</p>}
                    {!rmsLoading && !rmsError && !!marks.length && (
                      <ul className="space-y-1.5">
                        {marks.map(({ e, value }) => (
                          <li key={e.id} className="flex items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm">
                            <span className="min-w-0 truncate">{e.name}</span>
                            <span className="shrink-0 font-medium tabular-nums">{formatMark(value, (e.unit || "kg") as ExerciseUnit)}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">No tienes permiso para ver marcas.</p>
                )}
              </TabsContent>

              <TabsContent value="metricas" className="mt-0 space-y-4">
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Asistencia del mes</h3>
                  <div className="flex items-center justify-between gap-2">
                    <Button size="icon" variant="ghost" aria-label="Mes anterior" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1))}><ChevronLeft /></Button>
                    <p className="text-sm font-medium capitalize">{month.toLocaleDateString("es-ES", { month: "long", year: "numeric" })}</p>
                    <Button size="icon" variant="ghost" aria-label="Mes siguiente" onClick={() => setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1))}><ChevronRight /></Button>
                  </div>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                    <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold">{used}{limit !== null && <span className="text-sm font-normal text-muted-foreground"> / {limit}</span>}</p><p className="text-xs text-muted-foreground">{limit !== null ? "Clases del cupo" : "Clases contadas"}</p></div>
                    <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold text-success">{count("attended")}</p><p className="text-xs text-muted-foreground">Asistió</p></div>
                    <div className="rounded-lg border border-border p-2"><p className="font-display text-xl font-bold text-destructive">{count("missed")}</p><p className="text-xs text-muted-foreground">Faltó</p></div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">El cupo cuenta las reservas y la lista de espera del mes, también las faltas. No cuentan «No voy» ni las clases canceladas.</p>
                </section>
                <section>
                  <h3 className="mb-2 text-sm font-semibold">Historial del mes</h3>
                  {isError && <p role="alert" className="text-sm text-destructive">No se pudo cargar el historial.</p>}
                  {isLoading && <p className="text-sm text-muted-foreground">Cargando clases…</p>}
                  {!isLoading && !isError && list.length === 0 && <p className="py-3 text-sm text-muted-foreground">Sin clases este mes.</p>}
                  <ul className="space-y-1.5">{list.map((r) => {
                    const o = attendanceOutcome(r);
                    return <li key={r.class_id}><Link to="/class/$classId" params={{ classId: r.class_id }} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm hover:border-primary"><span className="min-w-0"><span className="block truncate font-medium">{r.title}</span><span className="block text-xs capitalize text-muted-foreground">{fmt(r.starts_at)}</span></span><Badge variant="outline" className={cn("shrink-0", TONE[o])}>{OUTCOME_LABEL[o]}</Badge></Link></li>;
                  })}</ul>
                </section>
              </TabsContent>

              <TabsContent value="salud" className="mt-0">
                <section className="rounded-lg border border-border p-3">
                  <div className="flex items-center gap-1">
                    <h3 className="flex items-center gap-2 text-sm font-semibold"><HeartPulse className="h-4 w-4 text-warning" />Lesiones y salud</h3>
                    <InfoHelp label="Lesiones y salud">Lo escribe el socio en su perfil. Solo lo ve el equipo del gimnasio.</InfoHelp>
                  </div>
                  {note.isError
                    ? <p role="alert" className="mt-2 text-sm text-destructive">No se pudo cargar.</p>
                    : <p className="mt-2 whitespace-pre-wrap break-words text-sm text-muted-foreground">{note.isLoading ? "Cargando…" : note.data || "No ha indicado nada."}</p>}
                </section>
              </TabsContent>

              {showAdmin && admin && (
                <TabsContent value="admin" className="mt-0 space-y-4">
                  <p className="text-xs text-muted-foreground">Cambios de cuota, rol o acceso. Cada acción pide confirmación.</p>
                  {admin.manageQuotas && (
                    <div>
                      <p className="mb-1.5 text-sm font-semibold">Cuotas</p>
                      <div className="flex flex-wrap items-center gap-2">
                        {member.plans.map((a) => (
                          <Badge key={a.msId} variant="outline" className="gap-1">
                            {a.name}
                            <button type="button" aria-label={`Quitar ${a.name}`} className="ml-1 text-muted-foreground hover:text-destructive" disabled={admin.pending} onClick={() => setConfirm({ kind: "endQuota", msId: a.msId, planName: a.name })}>×</button>
                          </Badge>
                        ))}
                        {!member.plans.length && <span className="text-sm text-muted-foreground">Sin cuota activa</span>}
                        {availablePlans.length > 0 && (
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button size="icon" variant="outline" className="h-7 w-7" aria-label={`Añadir cuota a ${member.name}`} disabled={admin.pending}>
                                <Plus className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              {availablePlans.map((p) => (
                                <DropdownMenuItem key={p.id} onClick={() => admin.onAddQuota(p.id)}>{p.name}</DropdownMenuItem>
                              ))}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        )}
                      </div>
                    </div>
                  )}
                  {admin.manageRoles && admin.editable && (
                    <div>
                      <p className="mb-1.5 text-sm font-semibold">Rol</p>
                      <div className="flex flex-wrap gap-2">
                        {(Object.keys(ROLE) as TenantRole[]).map((k) => (
                          <Button key={k} size="sm" variant={member.role === k ? "default" : "outline"} disabled={admin.pending || member.role === k} onClick={() => setConfirm({ kind: "role", role: k })}>{ROLE[k]}</Button>
                        ))}
                      </div>
                      {member.role === "coach" && admin.customRoles.length > 0 && (
                        <Select value={member.custom_role_id ?? "full"} onValueChange={(v) => {
                          const roleId = v === "full" ? null : v;
                          const label = roleId ? (admin.customRoles.find((c) => c.id === roleId)?.name ?? "Nivel") : "Profesor (permisos por defecto)";
                          setConfirm({ kind: "customRole", roleId, label });
                        }} disabled={!!admin.pending}>
                          <SelectTrigger aria-label="Nivel de profesor" className="mt-2 h-9 w-full sm:w-56"><SelectValue placeholder="Nivel de profesor" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="full">Profesor (permisos por defecto)</SelectItem>
                            {admin.customRoles.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      )}
                      {member.role === "coach" && customName && <p className="mt-1 text-xs text-muted-foreground">Nivel: {customName}</p>}
                    </div>
                  )}
                  {admin.manageAccess && admin.editable && (
                    <>
                      <div>
                        <p className="mb-1.5 text-sm font-semibold">Estado de acceso</p>
                        {member.status === "active" ? (
                          confirmSuspend ? (
                            <div className="space-y-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                              <p className="text-sm text-muted-foreground">¿Seguro que quieres suspender a {member.name}? No podrá reservar hasta que lo reactives.</p>
                              <Input placeholder="Motivo (opcional)" value={suspendNote} onChange={(e) => setSuspendNote(e.target.value)} maxLength={200} />
                              <div className="flex flex-wrap gap-2">
                                <Button size="sm" variant="destructive" disabled={admin.pending} onClick={() => { admin.onSetStatus("suspended", suspendNote.trim() || null); setConfirmSuspend(false); setSuspendNote(""); }}><Ban className="h-4 w-4" />Confirmar suspensión</Button>
                                <Button size="sm" variant="ghost" onClick={() => { setConfirmSuspend(false); setSuspendNote(""); }}>Cancelar</Button>
                              </div>
                            </div>
                          ) : (
                            <Button size="sm" variant="outline" disabled={admin.pending} onClick={() => setConfirmSuspend(true)}><Ban className="h-4 w-4" />Suspender</Button>
                          )
                        ) : (
                          <div className="space-y-2">
                            {member.status_note && <p className="text-xs text-muted-foreground">Motivo: {member.status_note}</p>}
                            <Button size="sm" variant="outline" disabled={admin.pending} onClick={() => setConfirm({ kind: "reactivate" })}><CheckCircle2 className="h-4 w-4" />Reactivar</Button>
                          </div>
                        )}
                      </div>
                      <div className="border-t border-border pt-3">
                        <Button size="sm" variant="ghost" className="text-destructive" disabled={admin.pending} onClick={() => setConfirm({ kind: "remove" })}><Trash2 className="h-4 w-4" />Dar de baja del box</Button>
                      </div>
                    </>
                  )}
                </TabsContent>
              )}
            </div>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>

    <AlertDialog open={!!confirm} onOpenChange={(o) => { if (!o) setConfirm(null); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle className="break-words">{copy.title}</AlertDialogTitle>
          <AlertDialogDescription className="break-words">{copy.body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            className={copy.destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
            disabled={admin?.pending}
            onClick={(e) => { e.preventDefault(); runConfirm(); }}
          >{copy.action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>;
}
