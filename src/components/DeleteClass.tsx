import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { flushPush } from "@/lib/push/push.functions";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteClass } from "@/lib/data/box";
import { deleteImpact } from "@/lib/access/class-state";

/** Staff control: removes a class for good after spelling out what goes with it. */
export function DeleteClass({ cls, attendees, canCancel }: { cls: { id: string; title: string; status: string; starts_at: string; ends_at: string }; attendees: readonly { status: string; intent: string }[]; canCancel: boolean }) {
  const [open, setOpen] = useState(false);
  const [ack, setAck] = useState(false);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const flush = useServerFn(flushPush);
  const impact = deleteImpact(cls, attendees);
  const remove = useMutation({
    mutationFn: () => deleteClass(cls.id),
    onSuccess: async () => {
      toast.success("Clase eliminada");
      setOpen(false);
      flush({ data: {} }).catch(() => undefined);
      qc.invalidateQueries({ queryKey: ["my-plan"] });
      await navigate({ to: "/calendar" });
      qc.removeQueries({ queryKey: ["class", cls.id] });
      qc.invalidateQueries({ queryKey: ["classes"] });
      qc.invalidateQueries({ queryKey: ["notice-inbox"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo eliminar la clase"),
  });
  return <>
    <Button className="mt-4 ml-2 text-destructive hover:text-destructive" size="sm" variant="ghost" onClick={() => { setAck(false); setOpen(true); }}><Trash2 className="mr-1 h-4 w-4"/>Eliminar clase</Button>
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[88vh] overflow-y-auto">
        <DialogHeader><DialogTitle>¿Eliminar «{cls.title}»?</DialogTitle><DialogDescription>{new Date(cls.starts_at).toLocaleString("es-ES", { weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}</DialogDescription></DialogHeader>
        <ul className="list-disc space-y-2 pl-5 text-sm">{impact.lines.map((l) => <li key={l}>{l}</li>)}</ul>
        {impact.suggestCancel && canCancel && <p className="rounded-md border border-warning/40 bg-warning/10 p-3 text-sm">Si la clase se suspende por un imprevisto, es mejor «Cancelar clase»: avisa igualmente y queda visible como cancelada. Elimina solo las creadas por error o duplicadas.</p>}
        {impact.needsAck && <label className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={ack} onCheckedChange={(v) => setAck(v === true)} /><span>Entiendo que se {impact.people === 1 ? "borra la reserva de 1 persona" : `borran las reservas de ${impact.people} personas`}</span></label>}
        <DialogFooter className="gap-2"><Button variant="outline" onClick={() => setOpen(false)}>Volver</Button><Button variant="destructive" disabled={remove.isPending || (impact.needsAck && !ack)} onClick={() => remove.mutate()}>Eliminar clase</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </>;
}
