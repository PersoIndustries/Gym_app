import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { flushPush } from "@/lib/push/push.functions";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { supabase } from "@/integrations/supabase/client";
import { useSession } from "@/lib/auth/session";
import type { TenantRole } from "@/lib/domain/types";
import { pageHead } from "@/lib/seo";
import { membersQuery, plansQuery, addMembership, endMembership, changeMemberRole, setMemberStatus, removeMember } from "@/lib/data/gym";
import { PersonAvatar } from "@/components/PersonAvatar";
import { useState } from "react";
import { ChevronRight } from "lucide-react";
import { MemberSheet, type MemberSheetData } from "@/components/admin/MemberSheet";
import { Input } from "@/components/ui/input";
import { customRolesQuery, assignCustomRole } from "@/lib/data/roles";
import { canChangeMember, filterMembers, type MemberFilter, type MemberRow } from "@/lib/access/members";
import { cn } from "@/lib/utils";

const errText = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));

export const Route = createFileRoute("/_authenticated/admin/members")({ head: pageHead("Socios", "Socios, solicitudes y códigos del box."), component: Members });
const ROLE: Record<TenantRole, string> = { athlete: "Alumno", coach: "Profesor", admin: "Admin" };
const ok = <T,>(r: { error: unknown; data: T | null }) => { if (r.error) throw r.error; return r.data as T; };

function Members() {
  const { tenantId, user, refresh, can } = useSession();
  const qc = useQueryClient();
  const canQuotas = can("members.manage_quotas");
  const canRoles = can("members.manage_roles");
  const canAccess = can("members.manage_access");
  const canReview = can("members.review_join");
  const { data, isError } = useQuery(membersQuery(tenantId));
  const { data: plans = [] } = useQuery(plansQuery(tenantId));
  const { data: customRoles = [] } = useQuery({ ...customRolesQuery(tenantId), enabled: !!tenantId && canRoles });
  const name = Object.fromEntries((data?.profiles ?? []).map((p) => [p.id, p.full_name ?? "Sin nombre"]));
  const inv = () => qc.invalidateQueries({ queryKey: ["members"] });
  const assign = useMutation({ mutationFn: async (v: { id: string; roleId: string | null }) => { if (!tenantId) throw new Error("Selecciona un box"); await assignCustomRole(tenantId, v.id, v.roleId); }, onSuccess: () => { inv(); toast.success("Permisos actualizados"); }, onError: (e) => toast.error(errText(e)) });
  const quota = useMutation({ mutationFn: async (v: { uid: string; plan?: string; end?: string }) => { if (!tenantId) throw new Error("Selecciona un box"); if (v.end) await endMembership(tenantId, v.end); else if (v.plan) await addMembership(tenantId, v.uid, v.plan); }, onSuccess: (_d, v) => { inv(); qc.invalidateQueries({ queryKey: ["my-plan"] }); toast.success(v.end ? "Cuota retirada" : "Cuota añadida"); }, onError: (e) => toast.error(String(e)) });
  const flush = useServerFn(flushPush);
  const review = useMutation({ mutationFn: async (v: { id: string; approve: boolean }) => ok(await supabase.rpc("review_join_request", { _id: v.id, _approve: v.approve })), onSuccess: (_d, v) => { toast.success(v.approve ? "Socio aceptado" : "Solicitud rechazada"); inv(); qc.invalidateQueries({ queryKey: ["notice-inbox"] }); if (v.approve) void flush({ data: {} }).catch(() => undefined); }, onError: (e) => toast.error(errText(e)) });
  const setRole = useMutation({ mutationFn: async (v: { id: string; role: TenantRole }) => { if (!tenantId) throw new Error("Selecciona un box"); await changeMemberRole(tenantId, v.id, v.role); }, onSuccess: () => { inv(); refresh(); qc.invalidateQueries({ queryKey: ["coaches"] }); toast.success("Rol actualizado"); }, onError: (e) => toast.error(errText(e)) });
  const remove = useMutation({ mutationFn: async (id: string) => { if (!tenantId) throw new Error("Selecciona un box"); await removeMember(tenantId, id); }, onSuccess: () => { toast.success("Socio dado de baja del box"); setSheet(null); inv(); }, onError: (e) => toast.error(errText(e)) });
  const status = useMutation({ mutationFn: async (v: { id: string; status: "active" | "suspended"; note: string | null }) => { if (!tenantId) throw new Error("Selecciona un box"); await setMemberStatus(tenantId, v.id, v.status, v.note); }, onSuccess: (_d, v) => { toast.success(v.status === "suspended" ? "Socio suspendido: no podrá reservar" : "Socio reactivado"); inv(); }, onError: (e) => toast.error(errText(e)) });
  const [f, setF] = useState<MemberFilter>({ q: "", role: "all", state: "all" });
  const [sheet, setSheet] = useState<string | null>(null);
  const day = new Date().toLocaleDateString("sv-SE");
  const activeOf = (uid: string) => (data?.memberships ?? []).filter((x) => x.user_id === uid && x.status === "active" && x.starts_on <= day && (!x.ends_on || x.ends_on >= day)).flatMap((x) => { const p = plans.find((pl) => pl.id === x.plan_id); return p ? [{ ms: x, plan: p }] : []; });
  const rows: MemberRow[] = (data?.members ?? []).map((m) => ({ id: m.id, user_id: m.user_id, name: name[m.user_id] ?? "Sin nombre", role: m.role, status: m.status === "suspended" ? "suspended" : "active", quotas: activeOf(m.user_id).length }));
  const shown = filterMembers(rows, f);
  const selected = sheet ? data?.members.find((m) => m.user_id === sheet) : null;
  const selectedRow = selected ? rows.find((r) => r.id === selected.id) : null;
  const selectedActive = selected ? activeOf(selected.user_id) : [];
  const selectedProfile = selected ? data?.profiles.find((p) => p.id === selected.user_id) : null;
  const sheetMember: MemberSheetData | null = selected && selectedRow ? {
    user_id: selected.user_id,
    member_id: selected.id,
    name: name[selected.user_id] ?? "Sin nombre",
    avatar_url: selectedProfile?.avatar_url ?? null,
    preferred_level_name: selectedProfile?.preferred_level_name ?? null,
    role: selected.role,
    status: selectedRow.status,
    status_note: selected.status_note ?? null,
    custom_role_id: selected.custom_role_id,
    plans: selectedActive.map((a) => ({ msId: a.ms.id, planId: a.plan.id, name: a.plan.name, monthly: a.plan.monthly_class_limit, classes: a.plan.classes_enabled })),
  } : null;
  const pending = quota.isPending || setRole.isPending || status.isPending || remove.isPending || assign.isPending;

  return (
    <AppShell title="Socios">
      {isError && <p role="alert" className="text-destructive">No se pudieron cargar los socios.</p>}
      {!!data?.requests.length && <section className="mb-6">
        <h2 className="mb-2 font-semibold">Solicitudes pendientes ({data.requests.length})</h2>
        <div className="space-y-2">{data.requests.map((r) => (
          <div key={r.id} className="flex items-center justify-between rounded-lg border border-primary/50 bg-card px-4 py-3">
            <span className="font-medium">{name[r.user_id] ?? "Nuevo usuario"}</span>
            {canReview && <span className="flex gap-2"><Button size="sm" onClick={() => review.mutate({ id: r.id, approve: true })}>Aceptar</Button><Button size="sm" variant="ghost" onClick={() => review.mutate({ id: r.id, approve: false })}>Rechazar</Button></span>}
          </div>))}</div></section>}

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="mr-auto font-semibold">Socios ({rows.length})</h2>
        <Input value={f.q} onChange={(e) => setF({ ...f, q: e.target.value })} placeholder="Buscar por nombre…" className="h-9 w-full sm:w-56" />
        <Select value={f.role} onValueChange={(v) => setF({ ...f, role: v as MemberFilter["role"] })}><SelectTrigger aria-label="Filtrar por rol" className="h-9 w-32"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Todos</SelectItem>{Object.entries(ROLE).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent></Select>
        <Select value={f.state} onValueChange={(v) => setF({ ...f, state: v as MemberFilter["state"] })}><SelectTrigger aria-label="Filtrar por estado" className="h-9 w-36"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">Cualquier estado</SelectItem><SelectItem value="active">Activos</SelectItem><SelectItem value="suspended">Suspendidos</SelectItem><SelectItem value="with_quota">Con cuota</SelectItem><SelectItem value="no_quota">Sin cuota</SelectItem></SelectContent></Select>
      </div>
      {!shown.length && <p className="py-6 text-sm text-muted-foreground">Ningún socio coincide con el filtro.</p>}
      <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
        {shown.map((r) => {
          const m = data!.members.find((x) => x.id === r.id)!;
          const active = activeOf(m.user_id);
          const planLabel = active.length ? active.map((a) => a.plan.name).join(" · ") : "Sin cuota";
          const secondary = [ROLE[r.role], planLabel, r.status === "suspended" ? "Suspendido" : null].filter(Boolean).join(" · ");
          return (
            <li key={m.id}>
              <button
                type="button"
                onClick={() => setSheet(m.user_id)}
                aria-label={`Abrir ficha de ${r.name}`}
                className={cn(
                  "flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50",
                  r.status === "suspended" && "opacity-80",
                )}
              >
                <PersonAvatar name={r.name} url={data!.profiles.find((p) => p.id === m.user_id)?.avatar_url} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{r.name}{m.user_id === user?.id ? " (tú)" : ""}</span>
                  <span className={cn("block truncate text-xs text-muted-foreground", r.status === "suspended" && "text-destructive")}>{secondary}</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </button>
            </li>
          );
        })}
      </ul>
      {tenantId && (
        <MemberSheet
          key={sheet ?? "none"}
          tenantId={tenantId}
          member={sheetMember}
          onClose={() => setSheet(null)}
          visibility={{ health: can("members.view_health"), metrics: can("members.view_metrics") }}
          admin={(canQuotas || canRoles || canAccess) && sheetMember && selectedRow ? {
            manageQuotas: canQuotas,
            manageRoles: canRoles,
            manageAccess: canAccess,
            editable: canChangeMember(selectedRow, user?.id, rows),
            catalog: plans.map((p) => ({ id: p.id, name: p.name })),
            customRoles: customRoles.map((c) => ({ id: c.id, name: c.name })),
            pending,
            onAddQuota: (planId) => quota.mutate({ uid: sheetMember.user_id, plan: planId }),
            onEndQuota: (msId) => quota.mutate({ uid: sheetMember.user_id, end: msId }),
            onSetRole: (next) => setRole.mutate({ id: sheetMember.member_id, role: next }),
            onAssignCustomRole: (roleId) => assign.mutate({ id: sheetMember.member_id, roleId }),
            onSetStatus: (next, note) => status.mutate({ id: sheetMember.member_id, status: next, note }),
            onRemove: () => remove.mutate(sheetMember.member_id),
          } : null}
        />
      )}
    </AppShell>
  );
}
