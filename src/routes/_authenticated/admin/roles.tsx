import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { useSession } from "@/lib/auth/session";
import { pageHead } from "@/lib/seo";
import { COACH_DEFAULT, PERMISSIONS, PERMISSION_GROUPS } from "@/lib/access/permissions";
import { settingsQuery } from "@/lib/data/box";
import { customRolesQuery, deleteCustomRole, saveCustomRole, setCoachPermissions, type CustomRole } from "@/lib/data/roles";

export const Route = createFileRoute("/_authenticated/admin/roles")({ head: pageHead("Roles y permisos", "Roles personalizados del equipo y sus permisos."), component: Roles });
const errText = (e: unknown) => (e && typeof e === "object" && "message" in e ? String((e as { message: unknown }).message) : String(e));

type EditTarget =
  | { kind: "coach"; permissions: string[] }
  | { kind: "custom"; id: string | null; name: string; description: string; permissions: string[] };

function Roles() {
  const { tenantId, refresh } = useSession();
  const qc = useQueryClient();
  const { data: roles = [] } = useQuery(customRolesQuery(tenantId));
  const { data: settings } = useQuery(settingsQuery(tenantId));
  const coachPerms = (settings?.coach_permissions as string[] | null | undefined) ?? null;
  const coachEffective = coachPerms ?? [...COACH_DEFAULT];
  const [edit, setEdit] = useState<EditTarget | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const inv = () => {
    void qc.invalidateQueries({ queryKey: ["custom-roles"] });
    void qc.invalidateQueries({ queryKey: ["settings"] });
    void qc.invalidateQueries({ queryKey: ["session-roles"] });
    refresh();
  };
  const save = useMutation({
    mutationFn: async () => {
      if (!tenantId || !edit) return;
      if (edit.kind === "coach") {
        await setCoachPermissions(tenantId, edit.permissions);
        return;
      }
      await saveCustomRole(tenantId, edit.id, { name: edit.name.trim(), description: edit.description.trim() || null, permissions: edit.permissions });
    },
    onSuccess: () => { toast.success("Rol guardado"); setEdit(null); inv(); },
    onError: (e) => toast.error(errText(e)),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { if (tenantId) await deleteCustomRole(tenantId, id); },
    onSuccess: () => { toast.success("Rol eliminado"); setEdit(null); inv(); void qc.invalidateQueries({ queryKey: ["members"] }); },
    onError: (e) => toast.error(errText(e)),
  });
  const openCoach = () => setEdit({ kind: "coach", permissions: [...coachEffective] });
  const openCustom = (r?: CustomRole) => setEdit(r
    ? { kind: "custom", id: r.id, name: r.name, description: r.description ?? "", permissions: [...r.permissions] }
    : { kind: "custom", id: null, name: "", description: "", permissions: [] });
  const toggle = (k: string) => {
    if (!edit) return;
    const permissions = edit.permissions.includes(k) ? edit.permissions.filter((p) => p !== k) : [...edit.permissions, k];
    setEdit({ ...edit, permissions });
  };
  useEffect(() => { if (edit) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [edit?.kind, edit && edit.kind === "custom" ? edit.id : "coach"]);

  return (
    <AppShell title="Roles y permisos">
      <p className="mb-4 text-sm text-muted-foreground">El admin siempre lo puede todo. El rol Profesor es editable y aplica a profesores sin nivel propio. Los niveles (Head coach, Ayudante…) se asignan desde Socios.</p>

      <div className="mb-4 overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50">
            <tr>
              <th className="p-2 text-left">Permiso</th>
              <th className="p-2" title="Siempre todo">Admin</th>
              <th className="p-2">
                <button type="button" className="inline-flex items-center gap-1 font-semibold hover:text-primary" onClick={openCoach} aria-label="Editar rol Profesor">
                  Profesor<Pencil className="h-3.5 w-3.5" />
                </button>
              </th>
              {roles.map((r) => (
                <th key={r.id} className="p-2">
                  <button type="button" className="inline-flex items-center gap-1 font-semibold hover:text-primary" onClick={() => openCustom(r)} aria-label={`Editar rol ${r.name}`}>
                    {r.name}<Pencil className="h-3.5 w-3.5" />
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map((g) => (
              <Fragment key={g}>
                <tr className="border-t border-border bg-muted/40">
                  <td colSpan={3 + roles.length} className="px-2 py-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</td>
                </tr>
                {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                  <tr key={p.key} className="border-t border-border">
                    <td className="p-2"><span className="font-medium">{p.label}</span><span className="block text-xs text-muted-foreground">{p.help}</span></td>
                    <td className="p-2 text-center text-primary">✓</td>
                    <td className="p-2 text-center">{coachEffective.includes(p.key) ? <span className="text-primary">✓</span> : <span className="text-muted-foreground">—</span>}</td>
                    {roles.map((r) => <td key={r.id} className="p-2 text-center">{r.permissions.includes(p.key) ? <span className="text-primary">✓</span> : <span className="text-muted-foreground">—</span>}</td>)}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mb-4 space-y-2">
        <h2 className="text-sm font-semibold">Roles editables</h2>
        <button type="button" onClick={openCoach} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left hover:border-primary">
          <span className="min-w-0">
            <span className="block font-medium">Profesor</span>
            <span className="block truncate text-xs text-muted-foreground">Base para profesores sin nivel propio · {coachEffective.length} permisos</span>
          </span>
          <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
        </button>
        {roles.map((r) => (
          <button key={r.id} type="button" onClick={() => openCustom(r)} className="flex w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 text-left hover:border-primary">
            <span className="min-w-0">
              <span className="block font-medium">{r.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{r.description || `${r.permissions.length} permisos`}</span>
            </span>
            <Pencil className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          </button>
        ))}
      </div>

      {edit ? (
        <form
          ref={formRef}
          className="mt-2 space-y-3 rounded-lg border border-primary/50 bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (edit.kind === "custom" && !edit.name.trim()) return;
            save.mutate();
          }}
        >
          <h2 className="font-semibold">
            {edit.kind === "coach" ? "Editar Profesor" : edit.id ? `Editar «${edit.name || "rol"}»` : "Nuevo rol"}
          </h2>
          {edit.kind === "coach" && <p className="text-xs text-muted-foreground">Afecta a profesores del box que no tengan un nivel asignado en Socios.</p>}
          {edit.kind === "custom" && (
            <>
              <Input required maxLength={40} placeholder="Nombre del rol (p. ej. Ayudante)" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} aria-label="Nombre del rol" />
              <Input maxLength={140} placeholder="Descripción (opcional)" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} aria-label="Descripción del rol" />
            </>
          )}
          <div className="space-y-4">
            {PERMISSION_GROUPS.map((g) => (
              <div key={g} className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{g}</p>
                {PERMISSIONS.filter((p) => p.group === g).map((p) => (
                  <label key={p.key} className="flex items-start gap-2 text-sm">
                    <Checkbox checked={edit.permissions.includes(p.key)} onCheckedChange={() => toggle(p.key)} />
                    <span><span className="font-medium">{p.label}</span><span className="block text-xs text-muted-foreground">{p.help}</span></span>
                  </label>
                ))}
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" size="sm" variant="outline" onClick={() => setEdit({ ...edit, permissions: PERMISSIONS.map((p) => p.key) })}>Marcar todos</Button>
            <Button type="button" size="sm" variant="outline" onClick={() => setEdit({ ...edit, permissions: [] })}>Quitar todos</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={save.isPending || (edit.kind === "custom" && !edit.name.trim())}>Guardar</Button>
            <Button type="button" variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
            {edit.kind === "custom" && edit.id && (
              <Button
                type="button"
                variant="ghost"
                className="ml-auto text-destructive"
                disabled={del.isPending}
                onClick={() => { if (confirm(`¿Eliminar el rol ${edit.name}? Sus profesores volverán a los permisos de Profesor.`)) del.mutate(edit.id!); }}
              >
                <Trash2 className="h-4 w-4" />Eliminar rol
              </Button>
            )}
          </div>
        </form>
      ) : (
        <Button className="mt-2" onClick={() => openCustom()}><Plus className="h-4 w-4" />Nuevo nivel</Button>
      )}
    </AppShell>
  );
}
