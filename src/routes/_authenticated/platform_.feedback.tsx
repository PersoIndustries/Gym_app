import { createFileRoute, Navigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Archive, Check, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { ConsoleShell } from "@/components/layout/ConsoleShell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useSession } from "@/lib/auth/session";
import {
  FEEDBACK_KIND_LABEL,
  FEEDBACK_STATUS_LABEL,
  type FeedbackKind,
  type FeedbackStatus,
} from "@/lib/access/feedback";
import { appFeedbackQuery, deleteAppFeedback, setAppFeedbackStatus } from "@/lib/data/feedback";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/_authenticated/platform_/feedback")({
  head: pageHead("Mejoras y fallos", "Ideas y errores enviados por usuarios de los gimnasios."),
  component: PlatformFeedback,
});

const err = (e: unknown) => toast.error(e instanceof Error ? e.message : "No se pudo guardar");

function PlatformFeedback() {
  const { platformRole, loading } = useSession();
  if (loading) return null;
  if (!platformRole) return <Navigate to="/dashboard" />;
  if (platformRole !== "super_admin") return <Navigate to="/platform" />;
  return <Console />;
}

function Console() {
  const qc = useQueryClient();
  const { data = [], isLoading, isError } = useQuery(appFeedbackQuery(true));
  const refresh = () => void qc.invalidateQueries({ queryKey: ["platform", "app-feedback"] });
  const setStatus = useMutation({
    mutationFn: ({ id, status }: { id: string; status: FeedbackStatus }) => setAppFeedbackStatus(id, status),
    onSuccess: () => { refresh(); toast.success("Estado actualizado"); },
    onError: err,
  });
  const del = useMutation({
    mutationFn: deleteAppFeedback,
    onSuccess: () => { refresh(); toast.success("Eliminado"); },
    onError: err,
  });
  const newCount = data.filter((r) => r.status === "new").length;
  return (
    <ConsoleShell
      title="Mejoras y fallos"
      subtitle="Ideas y errores enviados desde la app"
      action={newCount > 0 ? <Badge>{newCount} nuevos</Badge> : undefined}
    >
      {isError && <p role="alert" className="mb-4 text-destructive">No se pudo cargar el feedback.</p>}
      {isLoading && <p className="text-muted-foreground">Cargando…</p>}
      {!isLoading && !data.length && <p className="text-muted-foreground">Aún no hay mensajes.</p>}
      <ul className="space-y-3">
        {data.map((row) => (
          <li key={row.id} className="rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={row.kind === "bug" ? "destructive" : "default"}>
                    {FEEDBACK_KIND_LABEL[row.kind as FeedbackKind] ?? row.kind}
                  </Badge>
                  <Badge variant="outline">{FEEDBACK_STATUS_LABEL[row.status as FeedbackStatus] ?? row.status}</Badge>
                  {row.app_version && <span className="text-xs tabular-nums text-muted-foreground">{row.app_version}</span>}
                </div>
                <h2 className="mt-2 break-words font-semibold">{row.title}</h2>
                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-muted-foreground">{row.body}</p>
                <p className="mt-2 text-xs text-muted-foreground">
                  {row.author_name}
                  {row.tenant_name ? ` · ${row.tenant_name}` : ""}
                  {" · "}
                  {new Date(row.created_at).toLocaleString("es-ES")}
                </p>
              </div>
              <div className="flex shrink-0 gap-1">
                {row.status === "new" && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Marcar leído"
                    disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: row.id, status: "read" })}
                  >
                    <Check className="h-4 w-4" />
                  </Button>
                )}
                {row.status !== "archived" && (
                  <Button
                    size="icon"
                    variant="ghost"
                    aria-label="Archivar"
                    disabled={setStatus.isPending}
                    onClick={() => setStatus.mutate({ id: row.id, status: "archived" })}
                  >
                    <Archive className="h-4 w-4" />
                  </Button>
                )}
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label="Eliminar"
                  disabled={del.isPending}
                  onClick={() => { if (confirm("¿Eliminar este mensaje?")) del.mutate(row.id); }}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </ConsoleShell>
  );
}
