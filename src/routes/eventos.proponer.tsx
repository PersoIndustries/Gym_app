import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { EventProposalForm } from "@/components/events/EventProposalForm";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/eventos/proponer")({ head: pageHead("Proponer un evento", "¿Organizas una competición, carrera o quedada? Envíala para incluirla en el calendario de la comunidad de Meowscle."), component: ProposeEvent });

function ProposeEvent() {
  const [sent, setSent] = useState(false);
  const [formKey, setFormKey] = useState(0);
  return <div className="mx-auto max-w-2xl px-4 py-6">
    <header className="mb-6 grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3"><Link to="/" className="min-w-0"><Logo /></Link><Button asChild size="sm" variant="outline"><Link to="/auth">Entrar</Link></Button></header>
    <Link to="/eventos" className="mb-4 inline-flex items-center gap-1 text-sm text-muted-foreground"><ArrowLeft className="h-4 w-4" />Calendario</Link>
    {!sent && <>
      <h1 className="font-display text-3xl font-bold">Proponer un evento</h1>
      <p className="mt-1 text-muted-foreground">Para organizadores de competiciones, carreras y quedadas. No necesitas cuenta: revisamos cada propuesta antes de publicarla.</p>
    </>}
    <EventProposalForm
      key={formKey}
      {...(sent ? {} : { className: "mt-6" })}
      onSent={() => setSent(true)}
      successActions={
        <div className="mt-5 flex flex-col justify-center gap-2 sm:flex-row">
          <Button asChild><Link to="/eventos">Volver al calendario</Link></Button>
          <Button variant="outline" onClick={() => { setSent(false); setFormKey((k) => k + 1); }}>Proponer otro evento</Button>
        </div>
      }
    />
  </div>;
}
