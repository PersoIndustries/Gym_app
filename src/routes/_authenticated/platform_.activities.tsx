import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/lib/auth/session";
import { MODE_HELP, MODE_LABEL, type ActivityMode } from "@/lib/brand/activities";
import {
  deletePlatformActivity,
  platformActivitiesAdminQuery,
  savePlatformActivity,
  type PlatformActivity,
} from "@/lib/data/platform-catalog";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/platform_/activities")({
  head: pageHead("Actividades Meowscle", "Catálogo de actividades por defecto al crear un gimnasio."),
  component: PlatformActivities,
});

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Error");

type Form = { name: string; mode: ActivityMode; active: boolean; sort_order: number };
const blank = (): Form => ({ name: "", mode: "wod", active: true, sort_order: 0 });

function PlatformActivities() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  return <Console />;
}

function Console() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError, error } = useQuery(platformActivitiesAdminQuery());
  const [f, setF] = useState<Form>(blank());
  const [editId, setEditId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inv = () => {
    void qc.invalidateQueries({ queryKey: ["platform", "activity-catalog"] });
  };
  const close = () => { setOpen(false); setEditId(null); setF(blank()); setConfirmDelete(false); };
  const openCreate = () => {
    const max = data.reduce((m, a) => Math.max(m, a.sort_order), 0);
    setEditId(null);
    setF({ ...blank(), sort_order: max + 10 });
    setOpen(true);
  };
  const openEdit = (a: PlatformActivity) => {
    setEditId(a.id);
    setF({ name: a.name, mode: a.mode, active: a.active, sort_order: a.sort_order });
    setOpen(true);
  };
  const save = useMutation({
    mutationFn: () => savePlatformActivity({ id: editId, ...f }),
    onSuccess: () => { inv(); close(); toast.success(editId ? "Actividad actualizada" : "Actividad creada"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: () => deletePlatformActivity(editId!),
    onSuccess: () => { inv(); close(); toast.success("Actividad eliminada"); },
    onError: err,
  });
  const toggle = useMutation({
    mutationFn: (a: PlatformActivity) => savePlatformActivity({ id: a.id, name: a.name, mode: a.mode, active: !a.active, sort_order: a.sort_order }),
    onSuccess: () => { inv(); toast.success("Estado actualizado"); },
    onError: err,
  });

  return (
    <ConsoleShell
      title="Actividades"
      subtitle="Catálogo por defecto al crear un box. Renombrar no cambia las ya creadas en cada gimnasio."
      action={<Button onClick={openCreate}><Plus className="mr-1 h-4 w-4" />Nueva</Button>}
    >
      {isError && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudo cargar"}</p>}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {data.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className={`font-medium ${a.active ? "" : "text-muted-foreground line-through"}`}>{a.name}</p>
                <p className="text-xs text-muted-foreground">{MODE_LABEL[a.mode]} · orden {a.sort_order}</p>
              </div>
              <Switch checked={a.active} onCheckedChange={() => toggle.mutate(a)} aria-label={a.active ? "Desactivar" : "Activar"} />
              <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => openEdit(a)}><Pencil className="h-4 w-4" /></Button>
            </li>
          ))}
          {data.length === 0 && <li className="px-4 py-6 text-sm text-muted-foreground">No hay actividades. Crea la primera.</li>}
        </ul>
      )}

      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editId ? "Editar actividad" : "Nueva actividad"}</DialogTitle>
            <DialogDescription>Solo afecta altas nuevas y validación del catálogo. Los boxes existentes mantienen su nombre.</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input placeholder="Nombre" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            <Select value={f.mode} onValueChange={(v) => setF({ ...f, mode: v as ActivityMode })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.keys(MODE_LABEL) as ActivityMode[]).map((m) => (
                  <SelectItem key={m} value={m}>{MODE_LABEL[m]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{MODE_HELP[f.mode]}</p>
            <Input type="number" placeholder="Orden" value={f.sort_order} onChange={(e) => setF({ ...f, sort_order: Number(e.target.value) || 0 })} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.active} onCheckedChange={(active) => setF({ ...f, active })} />
              Activa (visible en altas y RPC)
            </label>
          </div>
          <DialogFooter className="gap-2 sm:justify-between">
            {editId ? (
              <Button variant="destructive" onClick={() => setConfirmDelete(true)} disabled={del.isPending}>
                <Trash2 className="mr-1 h-4 w-4" />Eliminar
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={close}>Cancelar</Button>
              <Button onClick={() => save.mutate()} disabled={save.isPending}>{editId ? "Guardar" : "Crear"}</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar del catálogo?</AlertDialogTitle>
            <AlertDialogDescription>No borra actividades ya creadas en los boxes. Los vínculos de ejercicios a este nombre dejarán de validarse.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={() => del.mutate()}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConsoleShell>
  );
}
