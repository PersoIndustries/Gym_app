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
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSession } from "@/lib/auth/session";
import { exerciseImageUrl, platformExercisesQuery, setExerciseCatalogActivities, type Exercise } from "@/lib/data/box";
import { activityCatalogQuery } from "@/lib/data/platform-catalog";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/seo";
import { EXERCISE_UNITS, UNIT_LABEL, type ExerciseUnit, unitSupportsPercentRm } from "@/lib/training/units";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/platform_/exercises")({
  head: pageHead("Ejercicios Meowscle", "Catálogo de ejercicios por defecto para todos los gimnasios."),
  component: PlatformExercises,
});

const CATS: { id: string; label: string }[] = [
  { id: "weightlifting", label: "Halterofilia / fuerza" },
  { id: "gymnastics", label: "Gimnásticos" },
  { id: "metcon", label: "Metcon" },
  { id: "monostructural", label: "Cardio" },
];
const CAT_LABEL = Object.fromEntries(CATS.map((c) => [c.id, c.label]));

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "Error");
const ok = <T,>(r: { error: unknown; data?: unknown }) => { if (r.error) throw r.error; return r.data as T; };

type Form = {
  name: string; category: string; uses_load: boolean; unit: ExerciseUnit;
  description: string; image_url: string; catalog_activity_names: string[];
};
const blank = (): Form => ({
  name: "", category: "weightlifting", uses_load: true, unit: "kg",
  description: "", image_url: "", catalog_activity_names: [],
});

function PlatformExercises() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  return <Console />;
}

function Console() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError, error } = useQuery(platformExercisesQuery());
  const { data: catalog = [] } = useQuery(activityCatalogQuery());
  const [f, setF] = useState<Form>(blank());
  const [editId, setEditId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("all");
  const [act, setAct] = useState<string>("all");
  const inv = () => void qc.invalidateQueries({ queryKey: ["platform-exercises"] });
  const close = () => { setOpen(false); setEditId(null); setF(blank()); setConfirmDelete(false); };
  const openCreate = () => { setEditId(null); setF(blank()); setOpen(true); };
  const openEdit = (e: Exercise) => {
    setEditId(e.id);
    setF({
      name: e.name, category: e.category, uses_load: e.uses_load, unit: (e.unit as ExerciseUnit) || "kg",
      description: e.description ?? "", image_url: e.image_url ?? "",
      catalog_activity_names: e.catalog_activity_names ?? [],
    });
    setOpen(true);
  };
  const setUnit = (unit: ExerciseUnit) => setF({ ...f, unit, uses_load: unitSupportsPercentRm(unit) ? f.uses_load || true : false });
  const toggleAct = (name: string) => setF((prev) => ({
    ...prev,
    catalog_activity_names: prev.catalog_activity_names.includes(name)
      ? prev.catalog_activity_names.filter((x) => x !== name)
      : [...prev.catalog_activity_names, name],
  }));
  const save = useMutation({
    mutationFn: async () => {
      if (!f.name.trim()) throw new Error("Pon un nombre");
      const row = {
        tenant_id: null as string | null,
        name: f.name.trim(),
        category: f.category,
        uses_load: f.uses_load,
        unit: f.unit,
        rm_lift: null,
        description: f.description.trim() || null,
        image_url: f.image_url.trim() || null,
      };
      let id = editId;
      if (editId) ok(await supabase.from("exercises").update(row).eq("id", editId).is("tenant_id", null));
      else {
        const created = ok<{ id: string }>(await supabase.from("exercises").insert(row).select("id").single());
        id = created.id;
      }
      await setExerciseCatalogActivities(id!, f.catalog_activity_names);
    },
    onSuccess: () => { const editing = !!editId; close(); inv(); void qc.invalidateQueries({ queryKey: ["exercises"] }); toast.success(editing ? "Ejercicio actualizado" : "Ejercicio añadido"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: async (id: string) => ok(await supabase.from("exercises").delete().eq("id", id).is("tenant_id", null)),
    onSuccess: () => { close(); inv(); void qc.invalidateQueries({ queryKey: ["exercises"] }); toast.success("Ejercicio eliminado del catálogo"); },
    onError: err,
  });
  const activityFilters = catalog.filter((a) => data.some((e) => e.catalog_activity_names.includes(a.name)));
  const filtered = data.filter((e) => {
    if (q.trim() && !e.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (cat !== "all" && e.category !== cat) return false;
    if (act !== "all" && !e.catalog_activity_names.includes(act)) return false;
    return true;
  });
  return (
    <ConsoleShell title="Ejercicios Meowscle" subtitle="Catálogo por defecto. Elige en qué actividades predefinidas se usa cada uno." action={<Button size="sm" onClick={openCreate}><Plus className="h-4 w-4" />Añadir</Button>}>
      <div className="mb-4 space-y-3">
        <Input className="max-w-md" placeholder="Buscar…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por tipo">
          <FilterChip active={cat === "all"} onClick={() => setCat("all")}>Todos</FilterChip>
          {CATS.map((c) => (
            <FilterChip key={c.id} active={cat === c.id} onClick={() => setCat(c.id)}>{c.label}</FilterChip>
          ))}
        </div>
        {activityFilters.length > 0 && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por actividad">
            <FilterChip active={act === "all"} onClick={() => setAct("all")}>Cualquier actividad</FilterChip>
            {activityFilters.map((a) => (
              <FilterChip key={a.name} active={act === a.name} onClick={() => setAct(a.name)}>{a.name}</FilterChip>
            ))}
          </div>
        )}
        {!isLoading && data.length > 0 && (
          <p className="text-xs text-muted-foreground">{filtered.length} de {data.length} ejercicios</p>
        )}
      </div>
      {isLoading && <p className="text-sm text-muted-foreground">Cargando…</p>}
      {isError && <p role="alert" className="text-sm text-destructive">No se pudo cargar el catálogo{error instanceof Error ? `: ${error.message}` : "."}</p>}
      {!isLoading && !isError && !filtered.length && <p className="text-sm text-muted-foreground">{data.length ? "Ningún ejercicio coincide con la búsqueda o el filtro." : "Aún no hay ejercicios de plataforma."}</p>}
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {filtered.map((e) => (
          <div key={e.id} className="flex gap-3 rounded-xl border border-border bg-card p-3">
            <img src={exerciseImageUrl(e)} alt="" className="h-14 w-14 shrink-0 rounded-md bg-muted object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{e.name}</p>
              <p className="text-xs text-muted-foreground">{CAT_LABEL[e.category] ?? e.category} · {UNIT_LABEL[(e.unit as ExerciseUnit)] ?? e.unit}</p>
              {e.catalog_activity_names.length > 0 && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{e.catalog_activity_names.join(", ")}</p>
              )}
              {e.description && <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">{e.description}</p>}
            </div>
            <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Editar ${e.name}`} onClick={() => openEdit(e)}><Pencil className="h-4 w-4" /></Button>
          </div>
        ))}
      </div>

      <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editId ? "Editar ejercicio" : "Nuevo ejercicio de plataforma"}</DialogTitle>
            <DialogDescription>Visible en todos los boxes salvo que lo oculten. Las actividades son las del catálogo Meowscle (las que elige un gym al crearse).</DialogDescription>
          </DialogHeader>
          <div className="grid gap-3">
            <label className="text-sm">Nombre<Input value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
            <label className="text-sm">Tipo
              <Select value={f.category} onValueChange={(v) => setF({ ...f, category: v })}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>{CATS.map((c) => <SelectItem key={c.id} value={c.id}>{c.label}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className="text-sm">Unidad
              <Select value={f.unit} onValueChange={(v) => setUnit(v as ExerciseUnit)}>
                <SelectTrigger className="mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>{EXERCISE_UNITS.map((u) => <SelectItem key={u} value={u}>{UNIT_LABEL[u]}</SelectItem>)}</SelectContent>
              </Select>
            </label>
            <label className={cn("flex items-center justify-between gap-3 text-sm")}>Usa carga<Switch checked={f.uses_load} onCheckedChange={(v) => setF({ ...f, uses_load: v })} /></label>
            <label className="text-sm">Explicación
              <Textarea className="mt-1" rows={4} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Cómo se ejecuta…" />
            </label>
            <label className="text-sm">URL de imagen
              <Input className="mt-1" type="url" value={f.image_url} onChange={(e) => setF({ ...f, image_url: e.target.value })} placeholder="https://…" />
            </label>
            <fieldset>
              <legend className="text-sm">Actividades del catálogo</legend>
              <p className="mb-2 text-xs text-muted-foreground">En los boxes, el filtro por actividad usará estas si el gym tiene una actividad con el mismo nombre.</p>
              <div className="flex max-h-48 flex-wrap gap-1.5 overflow-y-auto">
                {catalog.map((a) => {
                  const on = f.catalog_activity_names.includes(a.name);
                  return (
                    <button key={a.name} type="button" aria-pressed={on} onClick={() => toggleAct(a.name)} className={cn("rounded-full border px-2.5 py-0.5 text-xs transition-colors", on ? "border-primary bg-primary/10 text-foreground" : "border-dashed border-border text-muted-foreground")}>
                      {a.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          <DialogFooter className="flex-col gap-2">
            <div className="flex w-full flex-wrap gap-2">
              <Button className="flex-1" disabled={save.isPending || !f.name.trim()} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : editId ? "Guardar" : "Crear"}</Button>
              <Button variant="ghost" onClick={close}>Cancelar</Button>
            </div>
            {editId && (
              <Button variant="ghost" className="w-full text-destructive hover:text-destructive" onClick={() => setConfirmDelete(true)}>
                <Trash2 className="h-4 w-4" />Eliminar del catálogo
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar «{f.name.trim()}» del catálogo?</AlertDialogTitle>
            <AlertDialogDescription>Dejará de aparecer en los boxes. Los WODs y marcas que lo usen pueden quedar huérfanos. No se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={del.isPending} onClick={(e) => { e.preventDefault(); if (editId) del.mutate(editId); }}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ConsoleShell>
  );
}

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-0.5 text-xs transition-colors",
        active ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}
