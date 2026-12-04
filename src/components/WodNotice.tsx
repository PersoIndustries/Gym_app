import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { notifyWod } from "@/lib/data/notifications";
import { flushPush } from "@/lib/push/push.functions";

type Readiness = { booked: number; withSubscription: number; disabled: number; ready: number; recentCount: number };

/** Staff control: tell the people going to a class that its content is ready, now or at a chosen time. */
export function WodNotice({ classId, startsAt, scheduledAt, onDone }: { classId: string; startsAt: string; scheduledAt?: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [when, setWhen] = useState("");
  const flush = useServerFn(flushPush);
  const send = useMutation({
    mutationFn: async (at: Date | null) => {
      const n = await notifyWod(classId, at);
      if (at) return { n, at, people: 0, readiness: null as Readiness | null };
      const flushResult = await flush({ data: { classId } }).catch(() => null);
      return { n, at, people: flushResult?.people ?? 0, readiness: flushResult?.readiness ?? null };
    },
    onSuccess: ({ n, at, people, readiness }) => {
      if (at) {
        toast.success(`Aviso programado para el ${at.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`);
      } else if (people > 0) {
        toast.success(`Aviso enviado a ${people} ${people === 1 ? "persona" : "personas"}`);
      } else if (n === 0) {
        toast.success("Nadie apuntado a quien avisar");
      } else if (readiness && readiness.withSubscription === 0) {
        toast.error("Hay gente apuntada, pero nadie tiene avisos push activados en su dispositivo. Que lo activen en Perfil → Avisos.");
      } else if (readiness && readiness.ready === 0 && readiness.disabled > 0) {
        toast.error("Los apuntados tienen desactivado el aviso de entreno publicado.");
      } else {
        toast.error(n > 0 ? "No se pudo entregar el aviso. Revisa avisos push en el móvil." : "Nadie apuntado a quien avisar");
      }
      setOpen(false);
      onDone();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo avisar"),
  });
  const date = when ? new Date(when) : null;
  const valid = !!date && !Number.isNaN(date.getTime()) && date > new Date() && date < new Date(startsAt);
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button className="mt-4 ml-2" size="sm" variant="outline"><BellRing className="mr-1 h-4 w-4"/>Avisar del entreno</Button></PopoverTrigger>
    <PopoverContent className="w-72 space-y-3">
      <p className="text-sm text-muted-foreground">Avisa a quienes asisten de que ya pueden ver el contenido de la clase.</p>
      {scheduledAt && <p className="text-sm text-primary">Programado: {new Date(scheduledAt).toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>}
      <Button className="w-full" size="sm" disabled={send.isPending} onClick={() => send.mutate(null)}>Enviar ahora</Button>
      <div><Label htmlFor="wod-notice-at">O programar para</Label><Input id="wod-notice-at" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
      <Button className="w-full" size="sm" variant="outline" disabled={!valid || send.isPending} onClick={() => date && send.mutate(date)}>Programar aviso</Button>
    </PopoverContent>
  </Popover>;
}
