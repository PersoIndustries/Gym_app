import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "sonner";
import { appVersionLabel } from "@/lib/app-version";
import { useSession } from "@/lib/auth/session";
import { canSubmitFeedback, FEEDBACK_KIND_LABEL, type FeedbackKind } from "@/lib/access/feedback";
import { submitAppFeedback } from "@/lib/data/feedback";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

/** Pie de marca Meowscle con versión y canal de ideas/fallos. */
export function AppCredit({ prefix }: { prefix?: string }) {
  const { user, tenantId, platformRole, suspended } = useSession();
  const isPlatformStaff = platformRole === "super_admin" || platformRole === "developer";
  const isActiveMember = !!tenantId && !suspended;
  const showLink = canSubmitFeedback({
    authenticated: !!user,
    isPlatformStaff,
    isActiveMember,
  });
  // Si está suspendido en el box activo, no enviar tenant_id (el RPC exige membership active).
  const submitTenantId = isActiveMember ? tenantId : null;
  return (
    <div className="text-center text-[11px] text-muted-foreground">
      <p>
        {prefix ? <>{prefix} · </> : null}
        Powered by <span className="font-semibold">Meowscle</span>
      </p>
      <p className="mt-0.5 tabular-nums opacity-70">{appVersionLabel()}</p>
      {showLink ? <FeedbackLink tenantId={submitTenantId} /> : null}
    </div>
  );
}

function FeedbackLink({ tenantId }: { tenantId: string | null }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-1 text-[11px] text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
      >
        ¿Ideas o un fallo? Cuéntanos
      </button>
      <FeedbackDialog open={open} onOpenChange={setOpen} tenantId={tenantId} />
    </>
  );
}

function FeedbackDialog({
  open,
  onOpenChange,
  tenantId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  tenantId: string | null;
}) {
  const [kind, setKind] = useState<FeedbackKind>("idea");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const save = useMutation({
    mutationFn: () =>
      submitAppFeedback({
        title,
        body,
        kind,
        tenantId,
        appVersion: appVersionLabel(),
      }),
    onSuccess: () => {
      toast.success("¡Gracias! Lo revisaremos.");
      setTitle("");
      setBody("");
      setKind("idea");
      onOpenChange(false);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "No se pudo enviar"),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ayúdanos a mejorar</DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          Cuéntanos una idea o un fallo. Lo verá el equipo de Meowscle.
        </p>
        <div className="flex gap-2">
          {(Object.keys(FEEDBACK_KIND_LABEL) as FeedbackKind[]).map((k) => (
            <Button
              key={k}
              type="button"
              size="sm"
              variant={kind === k ? "default" : "outline"}
              onClick={() => setKind(k)}
            >
              {FEEDBACK_KIND_LABEL[k]}
            </Button>
          ))}
        </div>
        <label className="text-sm">
          Título
          <Input
            value={title}
            maxLength={80}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Resumen breve"
          />
        </label>
        <label className="text-sm">
          Detalle
          <Textarea
            value={body}
            maxLength={2000}
            onChange={(e) => setBody(e.target.value)}
            placeholder="Qué pasa o qué mejorarías"
            rows={4}
          />
        </label>
        <Button
          disabled={save.isPending || !title.trim() || !body.trim()}
          onClick={() => save.mutate()}
        >
          Enviar
        </Button>
      </DialogContent>
    </Dialog>
  );
}
