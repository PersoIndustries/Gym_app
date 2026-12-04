import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { BellRing } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSession } from "@/lib/auth/session";
import { enablePush, pushEnabledHere, pushSupported } from "@/lib/data/notifications";
import { clearPushOptInSkip, hasSkippedPushOptIn, skipPushOptIn } from "@/lib/push/opt-in";
import { getPushKey } from "@/lib/push/push.functions";
import { offerAppInstall } from "@/lib/pwa/install";

/** Asks once (until enabled or skipped) so athletes get cancellations and WOD notices on this device. */
export function PushOptIn() {
  const { user } = useSession();
  const getKey = useServerFn(getPushKey);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!user?.id || !pushSupported()) return;
    let cancelled = false;
    void (async () => {
      try {
        if (await pushEnabledHere()) {
          clearPushOptInSkip(user.id);
          return;
        }
        // Permission already granted: subscribe without another dialog.
        if (Notification.permission === "granted") {
          await enablePush(() => getKey());
          if (!cancelled) clearPushOptInSkip(user.id);
          return;
        }
        if (Notification.permission === "denied") return;
        if (hasSkippedPushOptIn(user.id)) return;
        if (!cancelled) setOpen(true);
      } catch {
        if (!cancelled && Notification.permission !== "denied" && !hasSkippedPushOptIn(user.id)) setOpen(true);
      }
    })();
    return () => { cancelled = true; };
  }, [user?.id, getKey]);

  if (!user?.id) return null;

  const activate = async () => {
    setBusy(true);
    try {
      await enablePush(() => getKey());
      clearPushOptInSkip(user.id);
      setOpen(false);
      toast.success("Avisos activados en este dispositivo");
      await offerAppInstall();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "No se pudieron activar los avisos");
    } finally {
      setBusy(false);
    }
  };

  const later = async () => {
    if (!(await pushEnabledHere())) skipPushOptIn(user.id);
    setOpen(false);
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) void later(); else setOpen(true); }}>
      <DialogContent className="max-w-sm" onPointerDownOutside={(e) => e.preventDefault()} onEscapeKeyDown={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><BellRing className="h-5 w-5 text-primary" />Activa los avisos</DialogTitle>
          <DialogDescription className="text-left">
            Es crítico enterarte si cancelan una clase a la que vas, si te liberan plaza o cuando el coach publica el entreno. Actívalos en este dispositivo (recomendado).
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button type="button" variant="ghost" disabled={busy} onClick={() => void later()}>Ahora no</Button>
          <Button type="button" disabled={busy} onClick={() => void activate()}>{busy ? "…" : "Activar avisos"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
