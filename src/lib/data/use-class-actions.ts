import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { bookClass, leaveClass } from "./box";
import type { Intent } from "@/lib/access/attendance";
import { useServerFn } from "@tanstack/react-start";
import { flushPush } from "@/lib/push/push.functions";

export function useClassActions() {
  const qc = useQueryClient();
  const flush = useServerFn(flushPush);
  const done = () => { qc.invalidateQueries({ queryKey: ["classes"] }); qc.invalidateQueries({ queryKey: ["class"] }); qc.invalidateQueries({ queryKey: ["my-plan"] }); };
  const book = useMutation({ mutationFn: (v: { id: string; intent: Intent }) => bookClass(v.id, v.intent),
    onSuccess: (st) => { toast.success(st === "waitlist" ? "Clase llena: estás en lista de espera" : "Asistencia guardada"); done(); },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo reservar") });
  const leave = useMutation({ mutationFn: (id: string) => leaveClass(id), onSuccess: () => { toast.success("Reserva anulada"); done(); flush().catch(() => undefined); } });
  return { book, leave, busy: book.isPending || leave.isPending };
}
