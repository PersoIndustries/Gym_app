import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { notifyClass, notifyWod } from "@/lib/data/notifications";
import { flushPush } from "@/lib/push/push.functions";
import { CLASS_NOTICE, CLASS_NOTICE_TEMPLATES, classNoticeError, cleanClassNotice } from "@/lib/access/notifications";

type Readiness = { booked: number; withSubscription: number; disabled: number; ready: number; recentCount: number };
type Mode = "wod" | "message";
const stamp = (d: Date) => d.toLocaleString("es-ES", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Staff control: tell the people going to a class that its content is ready (now or later), or send them a message of their own. */
export function ClassNotice({ classId, startsAt, scheduledAt, canWod, onDone }: { classId: string; startsAt: string; scheduledAt?: string | null; canWod: boolean; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<Mode>(canWod ? "wod" : "message");
  const [when, setWhen] = useState("");
  const [message, setMessage] = useState("");
  const flush = useServerFn(flushPush);
  const done = () => { setOpen(false); onDone(); };
  const send = useMutation({
    mutationFn: async (at: Date | null) => {
      const n = await notifyWod(classId, at);
      if (at) return { n, at, people: 0, readiness: null as Readiness | null };
      const flushResult = await flush({ data: { classId } }).catch(() => null);
      return { n, at, people: flushResult?.people ?? 0, readiness: flushResult?.readiness ?? null };
    },
    onSuccess: ({ n, at, people, readiness }) => {
      if (at) {
        toast.success(`Aviso programado para el ${stamp(at)}`);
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
      done();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo avisar"),
  });
  const custom = useMutation({
    mutationFn: async () => {
      const n = await notifyClass(classId, cleanClassNotice(message));
      if (n > 0) await flush({ data: {} }).catch(() => null);
      return n;
    },
    onSuccess: (n) => {
      toast.success(n > 0 ? `Aviso enviado a ${n} ${n === 1 ? "persona" : "personas"}. Lo verán en la campanita y en el móvil si tienen los avisos activados.` : "Nadie apuntado a quien avisar");
      if (n > 0) setMessage("");
      done();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo avisar"),
  });
  const date = when ? new Date(when) : null;
  const valid = !!date && !Number.isNaN(date.getTime()) && date > new Date() && date < new Date(startsAt);
  const length = cleanClassNotice(message).length;
  const wodOpen = canWod && new Date(startsAt) > new Date();
  const current: Mode = wodOpen ? mode : "message";
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger asChild><Button className="mt-4 ml-2" size="sm" variant="outline"><BellRing className="mr-1 h-4 w-4"/>Avisar a los asistentes</Button></PopoverTrigger>
    <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] space-y-3">
      {wodOpen && <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label="Tipo de aviso">
        <Button type="button" size="sm" role="radio" aria-checked={current === "wod"} variant={current === "wod" ? "default" : "outline"} onClick={() => setMode("wod")}>Entreno publicado</Button>
        <Button type="button" size="sm" role="radio" aria-checked={current === "message"} variant={current === "message" ? "default" : "outline"} onClick={() => setMode("message")}>Mensaje propio</Button>
      </div>}
      {current === "wod" ? <>
        <p className="text-sm text-muted-foreground">Avisa a quienes asisten de que ya pueden ver el contenido de la clase.</p>
        {scheduledAt && <p className="text-sm text-primary">Programado: {stamp(new Date(scheduledAt))}</p>}
        <Button className="w-full" size="sm" disabled={send.isPending} onClick={() => send.mutate(null)}>Enviar ahora</Button>
        <div><Label htmlFor="wod-notice-at">O programar para</Label><Input id="wod-notice-at" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></div>
        <Button className="w-full" size="sm" variant="outline" disabled={!valid || send.isPending} onClick={() => date && send.mutate(date)}>Programar aviso</Button>
      </> : <>
        <p className="text-sm text-muted-foreground">Escribe un mensaje para quienes están apuntados a esta clase, también en lista de espera.</p>
        <div className="flex flex-wrap gap-1">{CLASS_NOTICE_TEMPLATES.map((t) => <Button key={t.label} type="button" size="sm" variant="secondary" className="h-7 px-2 text-xs" onClick={() => setMessage(t.text)}>{t.label}</Button>)}</div>
        <div><Label htmlFor="class-notice-text">Mensaje</Label><Textarea id="class-notice-text" rows={3} maxLength={CLASS_NOTICE.max + 20} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Ej. Hoy entrenamos en la sala 2" /><p className={`mt-1 text-right text-xs ${length > CLASS_NOTICE.max ? "text-destructive" : "text-muted-foreground"}`}>{length}/{CLASS_NOTICE.max}</p></div>
        <Button className="w-full" size="sm" disabled={custom.isPending || !!classNoticeError(message)} onClick={() => custom.mutate()}>Enviar mensaje</Button>
      </>}
    </PopoverContent>
  </Popover>;
}
