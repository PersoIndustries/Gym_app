import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EventProposalForm } from "@/components/events/EventProposalForm";
import { useSession } from "@/lib/auth/session";

/** Enlace + modal para que cualquier usuario proponga un evento externo de comunidad. */
export function ProposeCommunityEventCta() {
  const { user } = useSession();
  const [open, setOpen] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const close = () => { setOpen(false); setFormKey((k) => k + 1); };
  const contactEmail = user?.email ?? "";
  const contactName = (user?.user_metadata?.["full_name"] as string | undefined)?.trim()
    || contactEmail.split("@")[0]
    || "";
  return (
    <>
      <p className="mt-8 text-center text-sm text-muted-foreground">
        <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setOpen(true)}>
          Solicita agregar un evento de la comunidad
        </button>
      </p>
      <Dialog open={open} onOpenChange={(v) => { if (!v) close(); else setOpen(true); }}>
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Proponer un evento</DialogTitle>
            <DialogDescription>Meowscle revisa cada propuesta antes de publicarla en el calendario de la comunidad.</DialogDescription>
          </DialogHeader>
          <EventProposalForm
            key={formKey}
            compact
            defaults={{ contact_name: contactName, contact_email: contactEmail }}
            successActions={<div className="mt-5"><Button className="w-full" onClick={close}>Cerrar</Button></div>}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
