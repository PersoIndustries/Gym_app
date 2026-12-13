import { useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useMutation } from "@tanstack/react-query";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { submitProposal } from "@/lib/data/events";
import { EVENT_FORMAT_LABEL, EVENT_KIND_LABEL, proposalError, type ProposalInput } from "@/lib/access/events";
import { cn } from "@/lib/utils";

export const EMPTY_PROPOSAL: ProposalInput = {
  title: "", kind: "competition", format: "individual", starts_at: "", ends_at: "",
  location: "", url: "", description: "", organization: "", contact_name: "", contact_email: "", contact_phone: "",
};

type Defaults = Partial<Pick<ProposalInput, "contact_name" | "contact_email" | "contact_phone" | "organization">>;

export function EventProposalForm({
  defaults,
  compact,
  className,
  onSent,
  successActions,
}: {
  defaults?: Defaults;
  compact?: boolean;
  className?: string;
  onSent?: () => void;
  successActions?: ReactNode;
}) {
  const [f, setF] = useState<ProposalInput>({ ...EMPTY_PROPOSAL, ...defaults });
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const markSent = () => { setSent(true); onSent?.(); };
  const up = (patch: Partial<ProposalInput>) => { setF((prev) => ({ ...prev, ...patch })); setError(null); };
  const send = useMutation({
    mutationFn: submitProposal,
    onSuccess: () => markSent(),
    onError: (e: unknown) => {
      const msg = (e as { message?: unknown } | null)?.message;
      setError(typeof msg === "string" && msg ? msg : "No se pudo enviar. Inténtalo de nuevo.");
    },
  });
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (trap) { markSent(); return; }
    const payload = compact
      ? { ...f, format: f.format || "individual", contact_name: f.contact_name || defaults?.contact_name || "", contact_email: f.contact_email || defaults?.contact_email || "" }
      : f;
    if (compact && (!payload.contact_name.trim() || !payload.contact_email.trim())) {
      setError("Completa tu nombre y correo en el perfil para enviar la propuesta.");
      return;
    }
    const problem = !payload.starts_at || !payload.ends_at ? "Indica cuándo empieza y cuándo termina" : proposalError(payload, new Date());
    if (problem) { setError(problem); return; }
    send.mutate(payload);
  };
  const reset = () => { setF({ ...EMPTY_PROPOSAL, ...defaults }); setSent(false); setError(null); };

  if (sent) {
    return (
      <div className={cn("rounded-xl border border-border bg-card p-6 text-center", className)}>
        <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
        <h2 className="mt-3 font-display text-2xl font-bold">Propuesta enviada</h2>
        <p className="mt-2 text-sm text-muted-foreground">El equipo de Meowscle la revisará. Si se aprueba, aparecerá en el calendario de la comunidad.</p>
        {successActions ?? (
          <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
            <Button type="button" variant="outline" onClick={reset}>Proponer otro evento</Button>
          </div>
        )}
      </div>
    );
  }

  return (
    <form onSubmit={submit} noValidate className={cn("space-y-4", !compact && "rounded-xl border border-border bg-card p-4 sm:p-6", className)}>
      <label className="block text-sm">Nombre del evento<Input required maxLength={120} value={f.title} onChange={(e) => up({ title: e.target.value })} /></label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={cn("block text-sm", compact && "sm:col-span-2")}>Tipo<Select value={f.kind} onValueChange={(kind) => up({ kind })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_KIND_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>
        {!compact && <label className="block text-sm">Formato<Select value={f.format} onValueChange={(format) => up({ format })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_FORMAT_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>}
        <label className="block text-sm">Empieza<Input required type="datetime-local" value={f.starts_at} onChange={(e) => up({ starts_at: e.target.value, ...(f.ends_at ? {} : { ends_at: e.target.value }) })} /></label>
        <label className="block text-sm">Termina<Input required type="datetime-local" value={f.ends_at} onChange={(e) => up({ ends_at: e.target.value })} /></label>
      </div>
      <label className="block text-sm">Lugar<Input required maxLength={200} placeholder="Ciudad y recinto" value={f.location} onChange={(e) => up({ location: e.target.value })} /></label>
      <label className="block text-sm">Web o inscripción (opcional)<Input type="url" inputMode="url" maxLength={500} placeholder="https://" value={f.url} onChange={(e) => up({ url: e.target.value })} /></label>
      <label className="block text-sm">Descripción (opcional)<Textarea maxLength={5000} rows={compact ? 3 : 4} value={f.description} onChange={(e) => up({ description: e.target.value })} /></label>
      {!compact && (
        <fieldset className="space-y-4 border-t border-border pt-4">
          <legend className="text-sm font-semibold">Tus datos de contacto</legend>
          <p className="text-xs text-muted-foreground">No se publican: solo los ve el equipo de Meowscle para revisar la propuesta.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">Tu nombre<Input required maxLength={120} autoComplete="name" value={f.contact_name} onChange={(e) => up({ contact_name: e.target.value })} /></label>
            <label className="block text-sm">Organización (opcional)<Input maxLength={120} autoComplete="organization" value={f.organization} onChange={(e) => up({ organization: e.target.value })} /></label>
            <label className="block text-sm">Correo<Input required type="email" maxLength={255} autoComplete="email" value={f.contact_email} onChange={(e) => up({ contact_email: e.target.value })} /></label>
            <label className="block text-sm">Teléfono (opcional)<Input type="tel" maxLength={30} autoComplete="tel" value={f.contact_phone} onChange={(e) => up({ contact_phone: e.target.value })} /></label>
          </div>
        </fieldset>
      )}
      {compact && <p className="text-xs text-muted-foreground">Usaremos tu nombre y correo de la cuenta para que Meowscle pueda contactarte si hace falta.</p>}
      <label className="hidden" aria-hidden="true">Web de la empresa<input tabIndex={-1} autoComplete="off" value={trap} onChange={(e) => setTrap(e.target.value)} /></label>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <Button type="submit" className="w-full sm:w-auto" disabled={send.isPending}>{send.isPending ? "Enviando…" : "Enviar propuesta"}</Button>
      <p className="text-xs text-muted-foreground">Al enviarla aceptas la <Link to="/privacidad" className="underline">política de privacidad</Link>.</p>
    </form>
  );
}
