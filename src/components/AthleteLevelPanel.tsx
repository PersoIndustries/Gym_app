import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Pencil } from "lucide-react";
import { toast } from "sonner";
import { ExerciseInfoDialog } from "@/components/ExerciseInfoDialog";
import { InfoHelp } from "@/components/InfoHelp";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { exerciseImageUrl, exercisesQuery, myProfileQuery, myRmsQuery, saveRm, type Exercise } from "@/lib/data/box";
import { levelsQuery, myExerciseLevelsQuery, setExerciseLevel, setPreferredLevel } from "@/lib/data/levels";
import { activitiesQuery } from "@/lib/data/gym";
import { useSession } from "@/lib/auth/session";
import { draftFromMark, formatMark, parseMarkInput, UNIT_LABEL, type ExerciseUnit, unitSupportsPercentRm } from "@/lib/training/units";
import { cn } from "@/lib/utils";

const CATS: Record<string, string> = {
  weightlifting: "Halterofilia/fuerza",
  gymnastics: "Gimnásticos",
  metcon: "Metcon",
  monostructural: "Cardio",
};

type ActivityFilter = "all" | "mine" | string;

export function AthleteLevelPanel({ myActivityIds }: { myActivityIds: string[] }) {
  const { user, tenantId } = useSession();
  const qc = useQueryClient();
  const { data: prof } = useQuery(myProfileQuery(user?.id));
  const { data: levels = [] } = useQuery(levelsQuery(tenantId));
  const { data: exercises = [] } = useQuery(exercisesQuery(tenantId));
  const { data: activities = [] } = useQuery(activitiesQuery(tenantId));
  const { data: exLevels = {} } = useQuery(myExerciseLevelsQuery(tenantId, user?.id));
  const { data: rms = {} } = useQuery(myRmsQuery());
  const [q, setQ] = useState("");
  const [act, setAct] = useState<ActivityFilter>("all");
  const [edit, setEdit] = useState<Exercise | null>(null);
  const [info, setInfo] = useState<Exercise | null>(null);
  const [levelDraft, setLevelDraft] = useState("default");
  const [markDraft, setMarkDraft] = useState("");

  const preferred = useMutation({
    mutationFn: (v: string) => setPreferredLevel(user!.id, v === "none" ? null : v),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["profile"] }); toast.success("Nivel guardado"); },
    onError: () => toast.error("No se pudo guardar el nivel"),
  });

  const save = useMutation({
    mutationFn: async () => {
      if (!edit || !tenantId || !user) throw new Error("Inicia sesión");
      const unit = (edit.unit || "kg") as ExerciseUnit;
      const raw = markDraft.trim();
      const value = raw === "" ? null : parseMarkInput(raw, unit);
      if (raw !== "" && value === null) throw new Error(unit === "time" ? "Usa el formato m:ss" : "Marca no válida");
      await setExerciseLevel(tenantId, user.id, edit.id, levelDraft === "default" ? null : levelDraft);
      if ((rms[edit.id] ?? null) !== value) await saveRm(edit.id, value, tenantId);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["exercise-levels"] });
      qc.invalidateQueries({ queryKey: ["rms"] });
      setEdit(null);
      toast.success("Guardado");
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo guardar"),
  });

  const openEdit = (e: Exercise) => {
    setEdit(e);
    setLevelDraft(exLevels[e.id] ?? "default");
    setMarkDraft(draftFromMark(rms[e.id], e.unit || "kg"));
  };

  const mineSet = useMemo(() => new Set(myActivityIds), [myActivityIds]);
  const filterActs = activities.filter((a) => exercises.some((e) => e.activity_type_ids.includes(a.id)) || mineSet.has(a.id));

  const shown = exercises.filter((e) => {
    if (q.trim() && !e.name.toLowerCase().includes(q.trim().toLowerCase())) return false;
    if (act === "all") return true;
    if (act === "mine") return e.activity_type_ids.some((id) => mineSet.has(id));
    return e.activity_type_ids.includes(act);
  });

  return (
    <div className="space-y-4">
      {levels.length > 0 && (
        <label className="flex items-center justify-between gap-4 border-b border-border pb-4">
          <span>
            <span className="block font-medium">Mi nivel en los WOD</span>
            <span className="text-xs text-muted-foreground">Se usa cuando un ejercicio no tiene nivel propio.</span>
          </span>
          <Select value={prof?.preferred_level_name ?? "none"} onValueChange={(v) => preferred.mutate(v)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="none">Sin preferencia</SelectItem>
              {levels.map((l) => <SelectItem key={l.id} value={l.name}>{l.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </label>
      )}

      <div className="flex items-center gap-1">
        <h2 className="font-semibold">Ejercicios del gimnasio</h2>
        <InfoHelp label="Nivel y marca">
          Cada ejercicio puede tener un nivel (RX, Scaled…) y tu marca personal. Usa el lápiz para editarlos.
          Filtra por las actividades de las clases a las que vas; el box enlaza cada ejercicio con sus actividades.
        </InfoHelp>
      </div>

      {!exercises.length ? (
        <p className="text-sm text-muted-foreground">Tu gimnasio aún no ha publicado ejercicios.</p>
      ) : (
        <>
          <Input placeholder="Buscar ejercicio…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar ejercicio" />
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por actividad">
            <FilterChip active={act === "all"} onClick={() => setAct("all")}>Todos</FilterChip>
            <FilterChip active={act === "mine"} onClick={() => setAct("mine")} disabled={!mineSet.size}>Mis clases</FilterChip>
            {filterActs.map((a) => (
              <FilterChip key={a.id} active={act === a.id} onClick={() => setAct(a.id)}>{a.name}</FilterChip>
            ))}
          </div>
          <div className="space-y-2">
            {shown.map((e) => {
              const unit = (e.unit || "kg") as ExerciseUnit;
              const levelName = exLevels[e.id];
              const hasMark = rms[e.id] != null;
              const mark = hasMark ? formatMark(rms[e.id], unit) : null;
              const cat = CATS[e.category] ?? e.category;
              const linked = e.activity_type_ids
                .map((id) => activities.find((a) => a.id === id)?.name)
                .filter(Boolean);
              return (
                <div key={e.id} className="flex items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                  <button type="button" className="shrink-0 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={`Ver explicación de ${e.name}`} onClick={() => setInfo(e)}>
                    <img src={exerciseImageUrl(e)} alt="" className="h-12 w-12 rounded-md bg-muted object-cover" />
                  </button>
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-0.5">
                      <p className="truncate font-medium">{e.name}</p>
                      <InfoHelp label={e.name}>
                        <p>{cat} · marca en {unit === "time" ? "tiempo (m:ss)" : UNIT_LABEL[unit]}{unitSupportsPercentRm(unit) ? " · admite % RM" : ""}</p>
                        {linked.length > 0 && <p className="mt-1">Actividades: {linked.join(", ")}</p>}
                      </InfoHelp>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {levels.length > 0 && (
                        <span className="rounded-md border border-border bg-muted/60 px-1.5 py-0.5 text-[11px] text-muted-foreground">
                          {levelName ?? "General"}
                        </span>
                      )}
                      <span className={cn(
                        "rounded-md px-2 py-0.5 font-display text-sm font-semibold tabular-nums",
                        hasMark ? "bg-primary/15 text-primary" : "border border-dashed border-border text-muted-foreground",
                      )}>
                        {mark ?? "Sin marca"}
                      </span>
                    </div>
                  </div>
                  <Button size="icon" variant="ghost" className="shrink-0" aria-label={`Editar ${e.name}`} onClick={() => openEdit(e)}>
                    <Pencil className="h-4 w-4" />
                  </Button>
                </div>
              );
            })}
            {!shown.length && <p className="py-4 text-sm text-muted-foreground">Ningún ejercicio coincide con la búsqueda o el filtro.</p>}
          </div>
        </>
      )}

      <ExerciseInfoDialog exercise={info} open={!!info} onOpenChange={(o) => { if (!o) setInfo(null); }} />

      <Dialog open={!!edit} onOpenChange={(o) => { if (!o) setEdit(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{edit?.name ?? "Ejercicio"}</DialogTitle>
          </DialogHeader>
          {edit && (() => {
            const unit = (edit.unit || "kg") as ExerciseUnit;
            return (
              <div className="grid gap-3">
                {levels.length > 0 && (
                  <label className="text-sm">Nivel
                    <Select value={levelDraft} onValueChange={setLevelDraft}>
                      <SelectTrigger className="mt-1" aria-label={`Nivel en ${edit.name}`}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="default">General</SelectItem>
                        {levels.map((l) => <SelectItem key={l.id} value={l.name}>{l.name}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  </label>
                )}
                <label className="text-sm">Mi marca ({unit === "time" ? "m:ss" : UNIT_LABEL[unit]})
                  <Input
                    className="mt-1 font-display text-lg"
                    inputMode={unit === "time" ? "text" : "decimal"}
                    placeholder={unit === "time" ? "m:ss" : "—"}
                    value={markDraft}
                    onChange={(ev) => setMarkDraft(unit === "time" ? ev.target.value : ev.target.value.replace(/[^0-9.,]/g, ""))}
                    aria-label={`Marca de ${edit.name}`}
                  />
                </label>
              </div>
            );
          })()}
          <DialogFooter>
            <Button variant="ghost" onClick={() => setEdit(null)}>Cancelar</Button>
            <Button disabled={save.isPending || !edit} onClick={() => save.mutate()}>{save.isPending ? "Guardando…" : "Guardar"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function FilterChip({ active, onClick, disabled, children }: { active: boolean; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "rounded-full border px-2.5 py-0.5 text-xs transition-colors disabled:opacity-40",
        active ? "border-border bg-muted text-foreground" : "border-dashed border-border text-muted-foreground",
      )}
    >
      {children}
    </button>
  );
}
