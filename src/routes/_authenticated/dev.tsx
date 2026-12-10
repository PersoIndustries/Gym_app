import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, Copy, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { deleteRoadmapItem, roadmapQuery, saveRoadmapItem } from "@/lib/data/platform";
import { PRIORITIES, duplicateTask, moveTask, sortTasks } from "@/lib/data/tasks";
import { useSession } from "@/lib/auth/session";
import type { RoadmapItem, RoadmapStatus, TaskPriority } from "@/lib/domain/types";
import { pageHead } from "@/lib/seo";
import { cn } from "@/lib/utils";

const COLS: { s: RoadmapStatus; label: string }[] = [
  { s: "pending", label: "Pendiente" },
  { s: "in_progress", label: "En progreso" },
  { s: "done", label: "Hecho" },
];
const PRIO_CLASS: Record<TaskPriority, string> = {
  urgent: "bg-destructive text-destructive-foreground",
  high: "bg-primary text-primary-foreground",
  medium: "bg-secondary text-secondary-foreground",
  low: "bg-muted text-muted-foreground",
};
const prioLabel = (p?: TaskPriority) => PRIORITIES.find((x) => x.p === (p ?? "medium"))!.label;
const STATUS_LABEL: Record<RoadmapStatus, string> = { pending: "Pendiente", in_progress: "En progreso", done: "Hecho" };

export const Route = createFileRoute("/_authenticated/dev")({ head: pageHead("Dev / Roadmap", "Tareas de la plataforma con prioridades."), component: Dev });

function Dev() {
  const { platformRole, loading } = useSession();
  const qc = useQueryClient();
  const { data: items = [], isLoading, error } = useQuery(roadmapQuery());
  const [title, setTitle] = useState("");
  const [q, setQ] = useState("");
  const [prio, setPrio] = useState<"all" | TaskPriority>("all");
  const [sortMode, setSortMode] = useState<"priority" | "manual">("priority");
  const [editing, setEditing] = useState<RoadmapItem | null>(null);
  const [selected, setSelected] = useState<string[]>([]);

  const persist = useMutation({
    mutationFn: async (list: RoadmapItem[]) => {
      for (const it of list) await saveRoadmapItem(it);
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["roadmap-items"] }),
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });
  const removeMut = useMutation({
    mutationFn: deleteRoadmapItem,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["roadmap-items"] });
      toast.success("Tarea eliminada");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar"),
  });

  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;

  const saveOne = async (it: RoadmapItem) => {
    try {
      await saveRoadmapItem(it);
      await qc.invalidateQueries({ queryKey: ["roadmap-items"] });
      toast.success("Tarea guardada");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudo guardar");
    }
  };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    const t = title.trim();
    if (!t) {
      toast.error("Escribe un título para la tarea");
      return;
    }
    const it: RoadmapItem = {
      id: crypto.randomUUID(),
      title: t,
      description: "",
      status: "pending",
      priority: "medium",
      tags: [],
      notes: "",
      sort_order: Math.max(0, ...items.map((i) => i.sort_order)) + 1,
    };
    setTitle("");
    setQ("");
    setPrio("all");
    await saveOne(it);
    setEditing(it);
  };

  const copy = async (i: RoadmapItem) => {
    const dup = duplicateTask(i, items, crypto.randomUUID());
    await saveOne(dup);
  };
  const copyText = async (i: RoadmapItem) => {
    await navigator.clipboard.writeText(`[${prioLabel(i.priority)}] ${i.title}\n${i.description}`);
    toast.success("Copiada al portapapeles");
  };
  const copyMany = async (list: RoadmapItem[], label: string) => {
    if (!list.length) {
      toast.error("No hay tareas para copiar");
      return;
    }
    await navigator.clipboard.writeText(tasksToText(list));
    toast.success(`${list.length} tareas copiadas (${label})`);
  };
  const toggleSel = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const remove = (id: string) => {
    if (confirm("¿Eliminar esta tarea?")) removeMut.mutate(id);
  };
  const reorder = (id: string, dir: -1 | 1) => {
    const next = moveTask(items, id, dir);
    persist.mutate(next);
  };

  const visible = items.filter((i) => (prio === "all" || (i.priority ?? "medium") === prio) && (i.title + i.description).toLowerCase().includes(q.toLowerCase()));
  const ordered = (s: RoadmapStatus) => {
    const col = visible.filter((i) => i.status === s);
    return sortMode === "priority" ? sortTasks(col) : [...col].sort((a, b) => a.sort_order - b.sort_order);
  };
  const done = items.filter((i) => i.status === "done").length;
  const urgent = items.filter((i) => i.priority === "urgent" && i.status !== "done").length;

  return (
    <ConsoleShell
      title="Dev / Roadmap"
      subtitle={isLoading ? "Cargando…" : `${done} de ${items.length} hechas · ${urgent} urgentes abiertas`}
      action={
        <form onSubmit={add} className="flex w-full gap-2 sm:w-auto">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Nueva tarea…" aria-label="Nueva tarea" className="min-w-0 flex-1 sm:w-64" />
          <Button type="submit">Añadir</Button>
        </form>
      }
    >
      {error && <p className="mb-4 text-sm text-destructive">{error instanceof Error ? error.message : "No se pudo cargar el roadmap"}</p>}
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar…" className="w-full sm:w-72" />
        <Select value={prio} onValueChange={(v) => setPrio(v as typeof prio)}>
          <SelectTrigger className="w-full sm:w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas las prioridades</SelectItem>
            {PRIORITIES.map((p) => (
              <SelectItem key={p.p} value={p.p}>
                {p.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={sortMode} onValueChange={(v) => setSortMode(v as typeof sortMode)}>
          <SelectTrigger className="w-full sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="priority">Ordenar por prioridad</SelectItem>
            <SelectItem value="manual">Orden manual</SelectItem>
          </SelectContent>
        </Select>
        <span className="ml-auto flex gap-2">
          <Button variant="secondary" size="sm" onClick={() => copyMany(sortTasks(items), "todas")}>
            <Copy />
            Copiar todas
          </Button>
          <Button variant="secondary" size="sm" onClick={() => copyMany(sortTasks(visible), "filtradas")}>
            <Copy />
            Copiar filtradas
          </Button>
          <Button size="sm" disabled={!selected.length} onClick={() => copyMany(items.filter((i) => selected.includes(i.id)), "seleccionadas")}>
            <Copy />
            Copiar seleccionadas ({selected.length})
          </Button>
        </span>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {COLS.map(({ s, label }) => (
          <section key={s} className="rounded-xl border border-border bg-sidebar p-4">
            <h2 className="mb-3 flex items-center justify-between text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              {label}
              <span>{ordered(s).length}</span>
            </h2>
            <div className="space-y-2">
              {ordered(s).map((i) => (
                <article key={i.id} className="group rounded-lg border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <input type="checkbox" aria-label="Seleccionar tarea" className="mt-1 accent-primary" checked={selected.includes(i.id)} onChange={() => toggleSel(i.id)} />
                    <button onClick={() => setEditing(i)} className="text-left font-medium hover:text-primary">
                      {i.title}
                    </button>
                    <span className={cn("shrink-0 rounded px-2 py-0.5 text-xs font-semibold", PRIO_CLASS[i.priority ?? "medium"])}>{prioLabel(i.priority)}</span>
                  </div>
                  {i.description && <p className="mt-1 line-clamp-3 text-sm text-muted-foreground">{i.description}</p>}
                  <div className="mt-3 flex flex-wrap items-center gap-1">
                    {COLS.map((c) => (
                      <button
                        key={c.s}
                        onClick={() => saveOne({ ...i, status: c.s })}
                        className={cn("rounded px-2 py-1 text-xs", c.s === i.status ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground hover:text-foreground")}
                      >
                        {c.label}
                      </button>
                    ))}
                    <span className="ml-auto flex gap-0.5">
                      {sortMode === "manual" && (
                        <>
                          <IconBtn t="Subir" on={() => reorder(i.id, -1)}>
                            <ArrowUp />
                          </IconBtn>
                          <IconBtn t="Bajar" on={() => reorder(i.id, 1)}>
                            <ArrowDown />
                          </IconBtn>
                        </>
                      )}
                      <IconBtn t="Editar" on={() => setEditing(i)}>
                        <Pencil />
                      </IconBtn>
                      <IconBtn t="Duplicar" on={() => copy(i)}>
                        <Copy />
                      </IconBtn>
                      <IconBtn t="Copiar texto" on={() => copyText(i)}>
                        <span className="text-[10px] font-bold">TXT</span>
                      </IconBtn>
                      <IconBtn t="Eliminar" on={() => remove(i.id)}>
                        <Trash2 />
                      </IconBtn>
                    </span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>
      {editing && (
        <EditDialog
          item={editing}
          onClose={() => setEditing(null)}
          onSave={async (it) => {
            await saveOne(it);
            setEditing(null);
          }}
        />
      )}
    </ConsoleShell>
  );
}

function tasksToText(list: RoadmapItem[]) {
  return COLS.map(({ s }) => {
    const col = list.filter((i) => i.status === s);
    if (!col.length) return "";
    return (
      `## ${STATUS_LABEL[s]} (${col.length})\n` +
      col.map((i) => `- [${prioLabel(i.priority)}] ${i.title}${i.description ? `\n  ${i.description}` : ""}`).join("\n")
    );
  })
    .filter(Boolean)
    .join("\n\n");
}

function IconBtn({ t, on, children }: { t: string; on: () => void; children: React.ReactNode }) {
  return (
    <button title={t} aria-label={t} onClick={on} className="flex h-7 w-7 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground [&_svg]:h-3.5 [&_svg]:w-3.5">
      {children}
    </button>
  );
}

function EditDialog({ item, onClose, onSave }: { item: RoadmapItem; onClose: () => void; onSave: (i: RoadmapItem) => void }) {
  const [d, setD] = useState({ ...item, priority: item.priority ?? ("medium" as TaskPriority) });
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Editar tarea</DialogTitle>
        </DialogHeader>
        <div className="grid gap-4">
          <div>
            <Label>Título</Label>
            <Input value={d.title} onChange={(e) => setD({ ...d, title: e.target.value })} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label>Prioridad</Label>
              <Select value={d.priority} onValueChange={(v) => setD({ ...d, priority: v as TaskPriority })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITIES.map((p) => (
                    <SelectItem key={p.p} value={p.p}>
                      {p.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Estado</Label>
              <Select value={d.status} onValueChange={(v) => setD({ ...d, status: v as RoadmapStatus })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {COLS.map((c) => (
                    <SelectItem key={c.s} value={c.s}>
                      {c.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div>
            <Label>Descripción</Label>
            <Textarea rows={4} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button onClick={() => onSave({ ...d, title: d.title.trim() || item.title, tags: [], notes: "" })}>Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
