import { HeartPulse } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** Aviso médico de un asistente. Solo se renderiza para el equipo del gimnasio y si hay nota. */
export function HealthBadge({ name, note }: { name: string; note: string | undefined }) {
  if (!note) return null;
  return <Popover><PopoverTrigger asChild><Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0 text-warning" aria-label={`Nota médica de ${name}`}><HeartPulse className="h-4 w-4" /></Button></PopoverTrigger><PopoverContent className="max-w-[calc(100vw-2rem)] text-sm" side="top"><p className="mb-1 font-semibold">Lesiones y salud</p><p className="whitespace-pre-wrap break-words text-muted-foreground">{note}</p><p className="mt-2 text-xs text-muted-foreground">Solo lo ve el equipo del gimnasio.</p></PopoverContent></Popover>;
}
