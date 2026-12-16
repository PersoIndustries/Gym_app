import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { exerciseImageUrl, type Exercise } from "@/lib/data/box";

const CATS: Record<string, string> = {
  weightlifting: "Halterofilia / fuerza",
  gymnastics: "Gimnásticos",
  metcon: "Metcon",
  monostructural: "Cardio",
};

export function ExerciseInfoDialog({
  exercise,
  open,
  onOpenChange,
}: {
  exercise: Pick<Exercise, "name" | "category" | "description" | "image_url"> | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!exercise) return null;
  const cat = CATS[exercise.category] ?? exercise.category;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{exercise.name}</DialogTitle>
        </DialogHeader>
        <img
          src={exerciseImageUrl(exercise)}
          alt=""
          className="aspect-square w-full rounded-lg bg-muted object-cover"
        />
        <p className="text-xs text-muted-foreground">{cat}</p>
        <p className="whitespace-pre-line text-sm text-muted-foreground">
          {exercise.description?.trim() || "Todavía no hay una explicación para este ejercicio."}
        </p>
      </DialogContent>
    </Dialog>
  );
}
