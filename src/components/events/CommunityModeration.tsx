import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Eye, EyeOff, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EventEditor } from "./EventEditor";
import { fmtEventDate } from "./EventCard";
import { moderateEvent, moderationEventsQuery } from "@/lib/data/events";
import { EVENT_STATUS_LABEL } from "@/lib/access/events";
import { OwnershipModeration } from "./EventOwnership";

type Patch = { id: string; status?: string; featured?: boolean; review_note?: string | null };
/** Moderación de la comunidad (Super Admin): revisar solicitudes de gimnasios, destacar, ocultar y publicar. */
export function CommunityModeration() {
  const qc = useQueryClient();
  const { data = [] } = useQuery(moderationEventsQuery());
  const m = useMutation({ mutationFn: ({ id, ...patch }: Patch) => moderateEvent(id, patch), onSuccess: () => qc.invalidateQueries({ queryKey: ["community-events"] }), onError: (e) => toast.error(e instanceof Error ? e.message : String(e)) });
  const rows = [...data].sort((a, b) => Number(b.status === "review") - Number(a.status === "review"));
  const waiting = data.filter(e => e.status === "review").length;
  const author = (e: (typeof data)[number]) => e.origin === "official" ? "Meowscle" : e.origin === "external" ? `Externo${e.tenants?.name ? ` · pedido por ${e.tenants.name}` : ""}` : e.tenants?.name ?? "Plataforma";
  return <><section className="mt-10">
    <div className="mb-3 flex items-center justify-between"><h2 className="text-lg font-semibold">Eventos de la comunidad{waiting > 0 && <span className="ml-2 rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{waiting} por revisar</span>}</h2><EventEditor tenant={null} /></div>
    <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full text-sm"><thead className="bg-muted/50 text-left text-xs text-muted-foreground"><tr><th className="p-3">Evento</th><th className="p-3">Origen</th><th className="p-3">Fecha</th><th className="p-3">Estado</th><th className="p-3 text-right">Acciones</th></tr></thead>
      <tbody>{rows.map(e => <tr key={e.id} className="border-t border-border"><td className="p-3 font-medium">{e.featured && <Star className="mr-1 inline h-3.5 w-3.5 text-primary" />}{e.title}</td><td className="p-3 text-muted-foreground">{author(e)}</td><td className="p-3">{fmtEventDate(e)}</td><td className="p-3">{EVENT_STATUS_LABEL[e.status] ?? e.status}{e.status === "rejected" && e.review_note ? `: ${e.review_note}` : ""}</td>
        <td className="p-3 text-right">{e.status === "review" ? <>
          <Button size="sm" onClick={() => m.mutate({ id: e.id, status: "published" })}>Aprobar</Button>
          <Button size="sm" variant="ghost" onClick={() => { const note = prompt("Motivo del rechazo (lo verá el gimnasio)"); if (note !== null) m.mutate({ id: e.id, status: "rejected", review_note: note || null }); }}>Rechazar</Button>
        </> : <>
          <Button size="sm" variant="ghost" onClick={() => m.mutate({ id: e.id, featured: !e.featured })}>{e.featured ? "Quitar destacado" : "Destacar"}</Button>
          <Button size="sm" variant="ghost" aria-label={e.status === "published" ? "Ocultar" : "Publicar"} onClick={() => m.mutate({ id: e.id, status: e.status === "published" ? "hidden" : "published" })}>{e.status === "published" ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</Button>
        </>}</td></tr>)}
        {!data.length && <tr><td colSpan={5} className="p-4 text-muted-foreground">Sin eventos.</td></tr>}</tbody></table></div>
  </section><OwnershipModeration /></>;
}
