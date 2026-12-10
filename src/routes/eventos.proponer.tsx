import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { submitProposal } from "@/lib/data/events";
import { EVENT_FORMAT_LABEL, EVENT_KIND_LABEL, proposalError, type ProposalInput } from "@/lib/access/events";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/eventos/proponer")({ head: pageHead("Proponer un evento", "¿Organizas una competición, carrera o quedada? Envíala para incluirla en el calendario de la comunidad de Meowscle."), component: ProposeEvent });

const EMPTY: ProposalInput = { title: "", kind: "competition", format: "individual", starts_at: "", ends_at: "", location: "", url: "", description: "", organization: "", contact_name: "", contact_email: "", contact_phone: "" };

function ProposeEvent() {
  const [f, setF] = useState(EMPTY);
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const up = (patch: Partial<ProposalInput>) => { setF({ ...f, ...patch }); setError(null); };
  const send = useMutation({ mutationFn: submitProposal, onSuccess: () => setSent(true), onError: (e: unknown) => { const msg = (e as { message?: unknown } | null)?.message; setError(typeof msg === "string" && msg ? msg : "No se pudo enviar. Inténtalo de nuevo."); } });
  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    if (trap) { setSent(true); return; } // campo trampa: solo lo rellenan los bots
    const problem = !f.starts_at || !f.ends_at ? "Indica cuándo empieza y cuándo termina" : proposalError(f, new Date());
    if (problem) { setError(problem); return; }
    send.mutate(f);
  };
  return <div className="mx-auto max-w-2xl px-4 py-6">
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><Link to="/" className="min-w-0"><Logo /></Link><Button asChild size="sm" variant="outline"><Link to="/auth">Entrar</Link></Button></header>
    <Link to="/eventos" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Calendario</Link>
    {sent ? <section className="rounded-xl border border-border bg-card p-6 text-center">
      <CheckCircle2 className="mx-auto h-10 w-10 text-primary" />
      <h1 className="mt-3 font-display text-2xl font-bold">Propuesta enviada</h1>
      <p className="mt-2 text-muted-foreground">El equipo de Meowscle la revisará. Si se aprueba, aparecerá en el calendario de la comunidad.</p>
      <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row"><Button asChild><Link to="/eventos">Volver al calendario</Link></Button><Button variant="outline" onClick={() => { setF(EMPTY); setSent(false); }}>Proponer otro evento</Button></div>
    </section> : <>
      <h1 className="font-display text-3xl font-bold">Proponer un evento</h1>
      <p className="mt-1 text-muted-foreground">Para organizadores de competiciones, carreras y quedadas. No necesitas cuenta: revisamos cada propuesta antes de publicarla.</p>
      <form onSubmit={submit} noValidate className="mt-6 space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
        <label className="block text-sm">Nombre del evento<Input required maxLength={120} value={f.title} onChange={e => up({ title: e.target.value })} /></label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">Tipo<Select value={f.kind} onValueChange={kind => up({ kind })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_KIND_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>
          <label className="block text-sm">Formato<Select value={f.format} onValueChange={format => up({ format })}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent>{Object.entries(EVENT_FORMAT_LABEL).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></label>
          <label className="block text-sm">Empieza<Input required type="datetime-local" value={f.starts_at} onChange={e => up({ starts_at: e.target.value, ...(f.ends_at ? {} : { ends_at: e.target.value }) })} /></label>
          <label className="block text-sm">Termina<Input required type="datetime-local" value={f.ends_at} onChange={e => up({ ends_at: e.target.value })} /></label>
        </div>
        <label className="block text-sm">Lugar<Input required maxLength={200} placeholder="Ciudad y recinto" value={f.location} onChange={e => up({ location: e.target.value })} /></label>
        <label className="block text-sm">Web o inscripción (opcional)<Input type="url" inputMode="url" maxLength={500} placeholder="https://" value={f.url} onChange={e => up({ url: e.target.value })} /></label>
        <label className="block text-sm">Descripción (opcional)<Textarea maxLength={5000} rows={4} value={f.description} onChange={e => up({ description: e.target.value })} /></label>
        <fieldset className="space-y-4 border-t border-border pt-4">
          <legend className="text-sm font-semibold">Tus datos de contacto</legend>
          <p className="text-xs text-muted-foreground">No se publican: solo los ve el equipo de Meowscle para revisar la propuesta.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">Tu nombre<Input required maxLength={120} autoComplete="name" value={f.contact_name} onChange={e => up({ contact_name: e.target.value })} /></label>
            <label className="block text-sm">Organización (opcional)<Input maxLength={120} autoComplete="organization" value={f.organization} onChange={e => up({ organization: e.target.value })} /></label>
            <label className="block text-sm">Correo<Input required type="email" maxLength={255} autoComplete="email" value={f.contact_email} onChange={e => up({ contact_email: e.target.value })} /></label>
            <label className="block text-sm">Teléfono (opcional)<Input type="tel" maxLength={30} autoComplete="tel" value={f.contact_phone} onChange={e => up({ contact_phone: e.target.value })} /></label>
          </div>
        </fieldset>
        <label className="hidden" aria-hidden="true">Web de la empresa<input tabIndex={-1} autoComplete="off" value={trap} onChange={e => setTrap(e.target.value)} /></label>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        <Button type="submit" className="w-full sm:w-auto" disabled={send.isPending}>{send.isPending ? "Enviando…" : "Enviar propuesta"}</Button>
        <p className="text-xs text-muted-foreground">Al enviarla aceptas la <Link to="/privacidad" className="underline">política de privacidad</Link>.</p>
      </form>
    </>}
  </div>;
}
