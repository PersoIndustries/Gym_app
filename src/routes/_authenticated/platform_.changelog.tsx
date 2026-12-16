import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useSession } from "@/lib/auth/session";
import { APP_VERSION } from "@/lib/app-version";
import {
  deleteChangelogEntry,
  platformChangelogQuery,
  saveChangelogEntry,
  type PlatformChangelogEntry,
} from "@/lib/data/platform-catalog";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/platform_/changelog")({
  head: pageHead("Novedades", "Registro de cambios por versión y día."),
  component: PlatformChangelog,
});

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Error");
const today = () => new Date().toISOString().slice(0, 10);

type Form = { version: string; released_on: string; title: string; body: string; published: boolean };
const blank = (): Form => ({ version: APP_VERSION, released_on: today(), title: "", body: "", published: false });

function PlatformChangelog() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  return <Console />;
}

function Console() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError, error } = useQuery(platformChangelogQuery(true));
  const [f, setF] = useState<Form>(blank());
  const [editId, setEditId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const inv = () => void qc.invalidateQueries({ queryKey: ["platform", "changelog"] });
  const close = () => { setOpen(false); setEditId(null); setF(blank()); setConfirmDelete(false); };
  const openCreate = () => { setEditId(null); setF(blank()); setOpen(true); };
  const openEdit = (e: PlatformChangelogEntry) => {
    setEditId(e.id);
    setF({ version: e.version, released_on: e.released_on, title: e.title, body: e.body, published: e.published });
    setOpen(true);
  };
  const save = useMutation({
    mutationFn: () => saveChangelogEntry({ id: editId, ...f }),
    onSuccess: () => { inv(); close(); toast.success(editId ? "Entrada actualizada" : "Entrada creada"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: () => deleteChangelogEntry(editId!),
    onSuccess: () => { inv(); close(); toast.success("Entrada eliminada"); },
    onError: err,
  });

  return (
    <ConsoleShell
      title="Novedades"
      subtitle="Resumen por versión y día. El roadmap interno sigue en Roadmap."
      action={<Button onClick={openCreate}><Plus className="mr-1 h-4 w-4" />Nueva entrada</Button>}
    >
      {isError && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudo cargar"}</p>}
      {isLoading ? (
        <p className="text-sm text-muted-foreground">Cargando…</p>
      ) : (
        <ul className="space-y-3">
          {data.map((e) => (
            <li key={e.id} className="rounded-xl border border-border bg-card p-4">
              <div className="flex flex-wrap items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{e.title}</p>
                    <Badge variant={e.published ? "default" : "outline"}>{e.published ? "Publicada" : "Borrador"}</Badge>
                    <span className="text-xs text-muted-foreground">v{e.version} · {e.released_on}</span>
                  </div>
                  {e.body && <p className="mt-2 whitespace-pre-wrap text-sm text-muted-foreground">{e.body}</p>}
                </div>
                <Button variant="ghost" size="icon" aria-label="Editar" onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
              </div>
            </li>
          ))}
          {data.length === 0 && <li className="text-sm text-muted-foreground">Aún no hay entradas. Añade la de la versión actual al publicar.</li>}
        </ul>
      )}

      <Dialog open={open} onOpenChange={(v) => !v && close()}>
        <DialogContent>
          <DialogHeader><DialogTitle>{editId ? "Editar novedad" : "Nueva novedad"}</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Input placeholder="Versión (0.7.0)" value={f.version} onChange={(e) => setF({ ...f, version: e.target.value })} />
              <Input type="date" value={f.released_on} onChange={(e) => setF({ ...f, released_on: e.target.value })} />
            </div>
            <Input placeholder="Título" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
            <Textarea placeholder="Qué cambió…" rows={5} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <Switch checked={f.published} onCheckedChange={(published) => setF({ ...f, published })} />
              Publicada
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
              <Button onClick={() => save.mutate()} disabled={save.isPending}>Guardar</Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar esta entrada?</AlertDialogTitle>
            <AlertDialogDescription>Se quita del historial de novedades.</AlertDialogDescription>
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
